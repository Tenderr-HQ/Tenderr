import test from "node:test";
import assert from "node:assert/strict";
import { AxiosError, AxiosHeaders } from "axios";
import { isUUID, isCompanionId } from "../src/api/ids";
import { destination, verifiedDestination } from "../src/utils/links";
import { createClient, pages } from "../src/api/client";
import { createSession } from "../src/auth/session";

const id = "12345678-1234-4321-8123-123456789abc";
test("account and relationship identifiers cannot be interchanged", () => {
  assert(isUUID(id));
  assert(isCompanionId(11));
  for (const bad of [id, "11", 0, -1, 0.2, Number.MAX_SAFE_INTEGER + 1, null])
    assert(!isCompanionId(bad));
  for (const bad of [1, "1", "-".repeat(36), id + "/", "", null])
    assert(!isUUID(bad));
});
test("verified link adapter requires a pinned origin and known route", () => {
  const origin = "https://links.example.invalid";
  assert.equal(
    verifiedDestination(origin + "/posts/" + id + "/", origin),
    "/post/" + id,
  );
  assert.equal(
    verifiedDestination(origin + "/profile/river/", origin),
    "/user/river",
  );
  assert.equal(
    verifiedDestination(origin + "/letters/" + id + "/", origin),
    "/letters?letter=" + id,
  );
  assert.equal(
    verifiedDestination(origin + "/verify-email?token=one", origin),
    "/verify-email?token=one",
  );
  for (const bad of [
    origin + ".test/home",
    origin + "/unknown",
    origin + "/home?token=one",
    "https://user@links.example.invalid/home",
  ])
    assert.equal(verifiedDestination(bad, origin), "/");
  assert.equal(destination("ornder://post/" + id), "/post/" + id);
  assert.equal(
    destination("ornder://letters?letter=" + id),
    "/letters?letter=" + id,
  );
  assert.equal(destination("ornder://post/" + "-".repeat(36)), "/");
});
test("hostile pagination links do not receive bearer credentials", async () => {
  const calls: string[] = [];
  const client = createClient(
    "https://api.example.invalid/api/",
    async (config) => {
      const url = new URL(config.url!, config.baseURL);
      assert.equal(url.origin, "https://api.example.invalid");
      assert.equal(config.headers.Authorization, "Bearer fixture");
      calls.push(url.pathname + url.search);
      return {
        config,
        status: 200,
        statusText: "",
        headers: new AxiosHeaders(),
        data: {
          results: [1],
          next: calls.length === 1 ? "https://elsewhere.invalid/steal" : null,
        },
      };
    },
  );
  for await (const rows of pages<number>((n) =>
    client.request("GET", "posts/?page=" + n, undefined, "fixture"),
  ))
    assert.equal(rows.length, 1);
  assert.deepEqual(calls, ["/api/posts/?page=1", "/api/posts/?page=2"]);
  await assert.rejects(
    client.request("GET", "//elsewhere.invalid/", undefined, "fixture"),
  );
  await assert.rejects(
    createClient("http://api.example.invalid/api/").request(
      "GET",
      "posts/",
      undefined,
      "fixture",
    ),
  );
});
test("malformed saved owner is discarded before refresh", async () => {
  let requests = 0,
    cleared = false;
  const auth = createSession(
    createClient("https://example.invalid/api/", async () => {
      requests++;
      throw Error();
    }),
    {
      async load() {
        return { id: "23", refresh: "fixture" };
      },
      async save(v) {
        cleared = v === null;
      },
    },
  );
  await auth.check();
  assert.equal(requests, 0);
  assert.equal(cleared, true);
  assert.equal(auth.snapshot().status, "guest");
});

test("a throttled restoration cannot rotate again during cooldown or clear its owner", async () => {
  let calls = 0;
  const auth = createSession(
    createClient("https://example.invalid/api/", async (config) => {
      calls++;
      throw new AxiosError("throttle", undefined, config, undefined, {
        config,
        status: 429,
        statusText: "",
        data: {},
        headers: new AxiosHeaders({ "retry-after": "90" }),
      });
    }),
    {
      async load() {
        return { id, refresh: "stored" };
      },
      async save() {
        assert.fail("keep credentials");
      },
    },
  );
  await auth.check();
  await auth.check();
  assert.equal(calls, 1);
  assert.equal(auth.snapshot().status, "offline");
});
test("restored access still requires the correct verified account", async () => {
  let cleared = false;
  const auth = createSession(
    createClient("https://example.invalid/api/", async (config) => ({
      config,
      status: 200,
      statusText: "",
      headers: new AxiosHeaders(),
      data:
        config.url === "auth/refresh/"
          ? { access: "short", refresh: "replacement" }
          : {
              id: "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa",
              is_email_verified: true,
            },
    })),
    {
      async load() {
        return { id, refresh: "stored" };
      },
      async save(value) {
        cleared = value === null;
      },
    },
  );
  await auth.check();
  assert(cleared);
  assert.equal(auth.snapshot().status, "guest");
});
