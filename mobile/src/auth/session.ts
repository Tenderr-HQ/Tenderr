import { isUUID } from "../api/ids";
import type { Method } from "axios";
import {
  ApiError,
  cancelled,
  createClient,
  invalid,
  VerificationRequired,
} from "../api/client";
import type {
  LoginPayload,
  RegisterPayload,
  OAuthPayload,
  MeDto,
  TokenPair,
} from "../api/types";

import { maskedEmail, validToken } from "./validation";
export interface StoredSession {
  hint?: string;
  id: string;
  refresh: string;
}
export interface Vault {
  load(): Promise<StoredSession | null>;
  save(value: StoredSession | null): Promise<void>;
}
export type Session =
  | { status: "loading" | "guest" | "verify" | "offline" }
  | { status: "ready"; viewer: MeDto };
type Pair = Pick<TokenPair, "access" | "refresh">;

export function createSession(
  client: ReturnType<typeof createClient>,
  vault: Vault,
) {
  let state: Session = { status: "loading" };
  const listeners = new Set<() => void>();
  let epoch = 0;
  let access: string | undefined;
  let stored: StoredSession | null = null;
  let rotation: Promise<void> | undefined;
  let checking: Promise<void> | undefined;
  let resendUntil = 0;
  let resending = false;
  let signingIn = false;
  let writes = Promise.resolve();
  function set(next: Session) {
    state = next;
    listeners.forEach((fn) => fn());
  }
  function assertCurrent(id: number) {
    if (id !== epoch) throw cancelled();
  }
  function persist(value: StoredSession | null) {
    const saving = writes.then(() => vault.save(value));
    writes = saving.catch(() => undefined);
    return saving;
  }
  function clear() {
    epoch++;
    access = rotation = checking = undefined;
    stored = null;
    resendUntil = 0;
    client.reset();
    set({ status: "guest" });
    return persist(null);
  }
  async function accept(
    pair: Pair,
    id: string,
    stamp: number,
    hint = stored?.hint,
  ) {
    assertCurrent(stamp);
    if (
      !isUUID(id) ||
      !pair ||
      typeof pair.access !== "string" ||
      !pair.access ||
      typeof pair.refresh !== "string" ||
      !pair.refresh
    )
      throw invalid();
    const next = { id, refresh: pair.refresh, hint };
    await persist(next);
    assertCurrent(stamp);
    access = pair.access;
    stored = next;
  }
  function refresh() {
    if (rotation) return rotation;
    if (!stored) throw cancelled();
    const stamp = epoch;
    const { id, refresh } = stored;
    rotation = client
      .request<Pair>("POST", "auth/refresh/", { refresh })
      .then((pair) => accept(pair, id, stamp))
      .catch(async (error: unknown) => {
        if (
          stamp === epoch &&
          error instanceof ApiError &&
          [400, 401].includes(error.status)
        )
          await clear();
        throw error;
      })
      .finally(() => {
        if (stamp === epoch) rotation = undefined;
      });
    return rotation;
  }
  async function authorized<T>(
    method: Method,
    path: string,
    data?: unknown,
    signal?: AbortSignal,
  ) {
    const stamp = epoch;
    if (!access || rotation) await refresh();
    assertCurrent(stamp);
    const token = access;
    try {
      return await client.request<T>(method, path, data, token, signal);
    } catch (error) {
      assertCurrent(stamp);
      if (error instanceof VerificationRequired) set({ status: "verify" });
      if (
        !(error instanceof ApiError) ||
        error.status !== 401 ||
        signal?.aborted
      )
        throw error;
      if (token === access) await refresh();
      assertCurrent(stamp);
      // Never automatically replay a write, particularly a relationship toggle.
      if (method !== "GET")
        throw new ApiError(401, "Session renewed. Please try again.");
      try {
        return await client.request<T>(method, path, data, access, signal);
      } catch (retry) {
        if (
          stamp === epoch &&
          retry instanceof ApiError &&
          retry.status === 401
        )
          await clear();
        if (stamp === epoch && retry instanceof VerificationRequired)
          set({ status: "verify" });
        throw retry;
      }
    }
  }
  function check() {
    if (checking) return checking;
    const stamp = epoch;
    checking = (async () => {
      try {
        if (!stored) {
          await writes;
          const saved = await vault.load();
          assertCurrent(stamp);
          if (!saved) {
            set({ status: "guest" });
            return;
          }
          if (!isUUID(saved.id)) {
            await clear();
            return;
          }
          stored = saved;
        }
        const viewer = await authorized<MeDto>("GET", "accounts/me/");
        assertCurrent(stamp);
        if (
          !viewer?.id ||
          viewer.id !== stored?.id ||
          typeof viewer.is_email_verified !== "boolean"
        ) {
          await clear();
          throw invalid();
        }
        set(
          viewer.is_email_verified
            ? { status: "ready", viewer }
            : { status: "verify" },
        );
      } catch (error) {
        if (stamp !== epoch) return;
        if (error instanceof VerificationRequired) {
          set({ status: "verify" });
          return;
        }
        if (
          state.status === "verify" ||
          (state.status === "ready" &&
            error instanceof ApiError &&
            (error.status === 0 || error.status === 429 || error.status >= 500))
        )
          return;
        set({ status: "offline" });
      }
    })().finally(() => {
      if (stamp === epoch) checking = undefined;
    });
    return checking;
  }
  async function signIn(
    ...args:
      | ["login", LoginPayload]
      | ["register", RegisterPayload]
      | ["oauth", OAuthPayload]
  ) {
    if (state.status !== "guest" || signingIn) throw cancelled();
    signingIn = true;
    try {
      const stamp = ++epoch;
      const pair = await client.request<TokenPair>(
        "POST",
        "auth/" + args[0] + "/",
        args[1],
      );
      await accept(pair, pair?.user?.id, stamp, maskedEmail(pair?.user?.email));
      if (
        pair.email_verification_required ||
        pair.user.is_email_verified === false
      )
        set({ status: "verify" });
      else await check();
    } finally {
      signingIn = false;
    }
  }
  async function logout() {
    const old = stored,
      token = access;
    const removed = clear();
    if (old && token)
      void client
        .request("POST", "auth/logout/", { refresh: old.refresh }, token)
        .catch(() => undefined);
    await removed;
  }
  return {
    snapshot: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    check,
    signIn,
    logout,
    emailHint: () => stored?.hint ?? "your email address",
    resendRemaining: () =>
      Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000)),
    async resend() {
      if (state.status !== "verify" || resending || Date.now() < resendUntil)
        throw cancelled();
      const stamp = epoch;
      resending = true;
      let delay = 60;
      try {
        await authorized("POST", "auth/email/resend/");
      } catch (error) {
        if (error instanceof ApiError)
          delay = Math.max(delay, error.retryAfter ?? 0);
        throw error;
      } finally {
        resending = false;
        if (stamp === epoch) resendUntil = Date.now() + delay * 1000;
      }
    },
    async verify(token: string) {
      if (!validToken(token)) throw invalid();
      await client.request("POST", "auth/email/verify/", { token });
      await check();
    },
    recover: (email: string) =>
      client.request("POST", "auth/password/reset/", { email }),
    resetPassword: (
      token: string,
      new_password: string,
      new_password_confirm: string,
    ) =>
      client.request("POST", "auth/password/reset/confirm/", {
        token,
        new_password,
        new_password_confirm,
      }),
    async request<T>(
      method: Method,
      path: string,
      data?: unknown,
      signal?: AbortSignal,
    ) {
      if (state.status !== "ready")
        throw new ApiError(403, "Verified session required.");
      return authorized<T>(method, path, data, signal);
    },
  };
}
