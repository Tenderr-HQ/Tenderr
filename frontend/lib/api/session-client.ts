import { ApiError } from "./errors";
import { deadline, defer, rateMessage, rateScope, retrySeconds, selectAccount, releaseAccount } from "./rate-limit";
import axios, { type AxiosAdapter } from "axios";

const destinations = /^\/(?:home|profile|settings|notifications|moderator|communities|saved|my-posts|create-post|explore|letters|post|user|category)(?:\/[A-Za-z0-9_@.-]+)*\/?$/;

export function safeDestination(input: string | null) {
  if (!input || input.length > 1024 || /[\u0000-\u001f\\#]/.test(input)) return "/home";
  const [path, query] = input.split("?", 2);
  if (!destinations.test(path) || path.split("/").some(part => part === "." || part === "..")) return "/home";
  const safe = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(query)) {
    if (["community", "kind", "page", "tab"].includes(key) && /^[\w-]+$/.test(value)) safe.set(key, value);
  }
  return path + (safe.size ? "?" + safe : "");
}

export function afterLogin() {
  return safeDestination(new URLSearchParams(window.location.search).get("next"));
}

let redirecting = false;
export function requireLogin(expired: boolean) {
  if (redirecting || ["/login", "/signup", "/verify-email", "/reset-password", "/forgot-password"].includes(location.pathname)) return;
  redirecting = true;
  if (expired) {
    try { sessionStorage.setItem("ornder:auth-feedback", "expired"); } catch { /* Storage disabled */ }
  }
  window.location.replace("/login?next=" + encodeURIComponent(safeDestination(location.pathname + location.search)));
}

// The lock only schedules browser requests. Cookies, exchange and replay stay server-side.
// Share normal requests, serialize the first request after expiry and account changes.
let usableUntil = 0;
let generation = 0;
let channel: BroadcastChannel | undefined;

export function subscribeToSessionChanges() {
  if (typeof BroadcastChannel === "undefined") return;
  channel = new BroadcastChannel("ornder-session");
  channel.onmessage = () => {
    generation++;
    window.dispatchEvent(new Event("ornder:session-change"));
    window.location.reload();
  };
  return () => { channel?.close(); channel = undefined; };
}

export function accountChanged() {
  generation++;
  if (typeof window !== "undefined") window.dispatchEvent(new Event("ornder:session-change"));
  usableUntil = 0;
  try { localStorage.removeItem("Ornder_explore_search_history"); } catch { /* Storage disabled */ }
  channel?.postMessage("changed");
}

const inFlight = new Map<string, ReturnType<AxiosAdapter>>();

export const sessionAdapter: AxiosAdapter = async config => {
  const scope = rateScope(config.baseURL ?? "", config.url ?? "");
  const auth = config.baseURL === "/api/auth/";
  const action = config.url ?? "";
  const run = async () => {
    const adapter = axios.getAdapter(axios.defaults.adapter);
    const stamp = generation;
    const dispatch = async () => {
      if (stamp !== generation || config.signal?.aborted) throw new axios.CanceledError();
      const until = deadline(scope);
      if (until) throw new ApiError({ status: 429, message: rateMessage, retryAfter: Math.ceil((until - Date.now()) / 1000) });
      let result;
      try {
        result = await adapter(config);
      } catch (error) {
        if (stamp !== generation) throw new axios.CanceledError();
        if (axios.isAxiosError(error) && error.response?.status === 429) {
          const headers = error.response.headers;
          const seconds = retrySeconds(headers["retry-after"]);
          const until = defer(scope, seconds);
          if (headers["x-ornder-retry-scope"] === "refresh") defer("anonymous", seconds);
          throw new ApiError({ status: 429, message: rateMessage, retryAfter: Math.ceil((until - Date.now()) / 1000) });
        }
        throw error;
      }
      if (stamp !== generation) throw new axios.CanceledError();
      if (auth && ["login","register","oauth"].includes(action) && result.data) {
        const body = typeof result.data === "string" ? JSON.parse(result.data) : result.data;
        if (body?.user?.id) await selectAccount(body.user.id);
      }
      if (auth && (action === "logout" || action === "logout-all" || action === "password/reset/confirm")) releaseAccount();
      const ttl = Number(result.headers["x-ornder-access-for"]);
      if (Number.isFinite(ttl)) usableUntil = Date.now() + Math.max(0, ttl - 60) * 1000;
      return result;
    };
    if (typeof navigator === "undefined" || !navigator.locks) return dispatch();
    const exclusive = config.baseURL === "/api/auth/" || Date.now() >= usableUntil;
    const signal = config.signal instanceof AbortSignal ? config.signal : undefined;
    return navigator.locks.request("ornder-session", { mode: exclusive ? "exclusive" : "shared", signal }, dispatch);
  };
  const sharedRead = /^(posts\/letters\/inbox|moderation\/queue\/(flags|reports)|notifications(\/unread-count)?)$/.test(action);
  if ((config.method === "get" && !sharedRead) || config.signal || (config.data && typeof config.data !== "string")) return run();
  // Keys live only for the duration of the operation and never leave memory.
  const key = JSON.stringify([generation,config.baseURL,config.method,action,config.params,config.data]);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const operation = run().finally(() => inFlight.delete(key));
  inFlight.set(key, operation);
  return operation;
};
