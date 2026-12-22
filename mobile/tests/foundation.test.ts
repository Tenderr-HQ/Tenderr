import { destination } from "../src/utils/links";
import assert from "node:assert/strict";
import test from "node:test";
import { AxiosError, AxiosHeaders, type AxiosAdapter } from "axios";
import { apiRoot } from "../src/config";
import { ApiError, createClient, pages } from "../src/api/client";
import { retrySeconds } from "../src/api/retry";
import { createSession } from "../src/auth/session";
import { publicName, notificationAuthor } from "../src/utils/identity";
import type { AuthorInfo, NotificationDto } from "../src/api/types";

const root = "https://example.invalid/api/";
test("only configured HTTPS API origins and internal paths are accepted", async () => {
  assert.equal(apiRoot(root.slice(0, -1)), root);
  for (const input of [
    undefined,
    "http://example.invalid/api/",
    "https://name@example.invalid/api/",
    "https://example.invalid/api/?session=1",
  ])
    assert.equal(apiRoot(input), undefined);
  const api = createClient(root, async () => {
    throw Error("unexpected network request");
  });
  for (const path of [
    "https://example.invalid/",
    "//other/",
    "../auth/",
    "posts/../",
    "%2e%2e/",
  ])
    await assert.rejects(api.request("GET", path), /Invalid API path/);
});
test("shared GET, isolated abort and cancellation on session reset", async () => {
  let calls = 0;
  const api = createClient(root, async (config) => {
    calls++;
    return new Promise((_, reject) =>
      config.signal?.addEventListener?.("abort", () =>
        reject(new Error("cancel")),
      ),
    );
  });
  const a = api.request("GET", "posts/");
  const b = api.request("GET", "posts/");
  const controller = new AbortController();
  const c = api.request(
    "GET",
    "posts/",
    undefined,
    undefined,
    controller.signal,
  );
  controller.abort();
  await assert.rejects(c, /cancelled/);
  assert.equal(calls, 2);
  api.reset();
  await Promise.all([a, b].map((task) => assert.rejects(task, /cancelled/)));
});
test("Retry-After covers writes and never replays them", async () => {
  const now = Date.UTC(2026, 0, 1);
  assert.equal(retrySeconds(new Date(now + 9000).toUTCString(), now), 9);
  assert.equal(retrySeconds("-2"), 60);
  let calls = 0;
  const throttle: AxiosAdapter = async (config) => {
    calls++;
    throw new AxiosError("private", undefined, config, undefined, {
      config,
      status: 429,
      statusText: "",
      data: null,
      headers: new AxiosHeaders({ "retry-after": "120" }),
    });
  };
  const api = createClient(root, throttle);
  for (const path of ["posts/", "accounts/me/"]) {
    await assert.rejects(
      api.request("POST", path),
      (error: unknown) =>
        error instanceof ApiError && error.status === 429 && !!error.retryAfter,
    );
  }
  assert.equal(calls, 1);
});
test("pagination uses local page numbers and stops on the final page", async () => {
  const seen: number[] = [];
  for await (const items of pages(async (page) => ({
    count: 2,
    next: page === 1 ? "https://example.invalid/next" : null,
    previous: null,
    results: [page],
  })))
    seen.push(...items);
  assert.deepEqual(seen, [1, 2]);
});
test("anonymous and masked actors never supply a relationship key", () => {
  const author: AuthorInfo = {
    type: "public",
    display: "Person",
    username: "Person",
    avatar_url: null,
    clickable: true,
  };
  assert.equal(publicName(author), "person");
  assert.equal(publicName(author, true), undefined);
  for (const type of ["private", "anonymous", "system"] as const)
    assert.equal(publicName({ ...author, type }), undefined);
  for (const type of ["comment", "letter", "system", "moderation"] as const) {
    assert.equal(
      notificationAuthor({
        type,
        actor_info: author,
        target_is_anonymous: false,
      } as NotificationDto),
      undefined,
    );
  }
  assert.equal(
    notificationAuthor({
      type: "reaction",
      actor_info: author,
      target_is_anonymous: true,
    } as NotificationDto),
    undefined,
  );
});
test("a missing session cannot reach a protected endpoint", async () => {
  let calls = 0;
  const auth = createSession(
    createClient(root, async () => {
      calls++;
      throw Error();
    }),
    { load: async () => null, save: async () => {} },
  );
  await auth.check();
  assert.equal(auth.snapshot().status, "guest");
  await assert.rejects(auth.request("GET", "posts/"), /Verified session/);
  assert.equal(calls, 0);
});

test("external intents only select known destinations", () => {
  assert.equal(destination("ornder://notifications"), "/notifications");
  assert.equal(
    destination("ornder:///verify-email?token=link-code"),
    "/verify-email?token=link-code",
  );
  for (const path of [
    "https://example.invalid/login",
    "ornder://home?token=hidden",
    "/../home",
    "//login",
    "/verify-email?token=abc&token=def",
    "/reset-password?token=%zz",
  ])
    assert.equal(destination(path), "/");
});

test("restoration is single-flight and a late storage read cannot undo logout", async () => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  let deletes = 0;
  const auth = createSession(createClient(), {
    async load() {
      reads++;
      await hold;
      return null;
    },
    async save(value) {
      assert.equal(value, null);
      deletes++;
    },
  });
  const first = auth.check();
  const second = auth.check();
  assert.equal(first, second);
  await Promise.resolve();
  assert.equal(reads, 1);
  await auth.logout();
  release();
  await first;
  assert.equal(deletes, 1);
  assert.equal(auth.snapshot().status, "guest");
});
test("secure storage failure stays closed and can be retried", async () => {
  let locked = true;
  const auth = createSession(createClient(), {
    async load() {
      if (locked) throw Error("locked");
      return null;
    },
    async save() {},
  });
  await auth.check();
  assert.equal(auth.snapshot().status, "offline");
  await assert.rejects(auth.request("GET", "accounts/me/"), /Verified session/);
  locked = false;
  await auth.check();
  assert.equal(auth.snapshot().status, "guest");
});

test("concurrent expired reads rotate once and switching clears the prior owner", async () => {
  let owner = "00000000-0000-4000-8000-000000000001",
    rotations = 0,
    expired = false;
  let saved: string | null = null;
  const client = createClient(root, async (config) => {
    const response = {
      config,
      status: 200,
      statusText: "",
      headers: new AxiosHeaders(),
    };
    if (config.url === "auth/login/")
      return {
        ...response,
        data: {
          user: { id: owner, is_email_verified: true },
          access: "old",
          refresh: "first",
        },
      };
    if (config.url === "auth/refresh/") {
      rotations++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return {
        ...response,
        data: { access: "replacement", refresh: "second" },
      };
    }
    if (expired && config.headers.Authorization === "Bearer old")
      throw new AxiosError("expired", undefined, config, undefined, {
        ...response,
        status: 401,
        data: null,
      });
    return { ...response, data: { id: owner, is_email_verified: true } };
  });
  const session = createSession(client, {
    async load() {
      return null;
    },
    async save(value) {
      saved = value?.id ?? null;
    },
  });
  await session.check();
  const login = () =>
    session.signIn("login", {
      email: owner + "@example.invalid",
      password: "fixture",
    });
  await login();
  expired = true;
  await Promise.all(
    ["posts/", "notifications/"].map((p) => session.request("GET", p)),
  );
  assert.equal(rotations, 1);
  await session.logout();
  assert.equal(saved, null);
  owner = "00000000-0000-4000-8000-000000000002";
  expired = false;
  await login();
  assert.equal(saved, "00000000-0000-4000-8000-000000000002");
  assert.equal(session.snapshot().status, "ready");
});
test("verification gate, cooldown and offline verification recovery", async () => {
  let online = false,
    verified = false;
  const client = createClient(root, async (config) => {
    const response = {
      config,
      status: 200,
      statusText: "",
      headers: new AxiosHeaders(),
    };
    if (config.url === "auth/register/")
      return {
        ...response,
        data: {
          user: {
            id: "00000000-0000-4000-8000-000000000001",
            is_email_verified: false,
          },
          access: "access",
          refresh: "refresh",
        },
      };
    if (config.url === "accounts/me/" && !online)
      throw new AxiosError("offline");
    return {
      ...response,
      data: {
        id: "00000000-0000-4000-8000-000000000001",
        is_email_verified: verified,
      },
    };
  });
  const session = createSession(client, {
    async load() {
      return null;
    },
    async save() {},
  });
  await session.check();
  await session.signIn("register", {
    email: "one@example.invalid",
    username: "one",
    password: "fixture",
    password_confirm: "fixture",
    full_name: "One",
  });
  await assert.rejects(session.request("GET", "posts/"));
  await session.resend();
  await assert.rejects(session.resend());
  await session.check();
  assert.equal(session.snapshot().status, "verify");
  online = verified = true;
  await session.check();
  assert.equal(session.snapshot().status, "ready");
  online = false;
  await session.check();
  assert.equal(session.snapshot().status, "ready");
});
