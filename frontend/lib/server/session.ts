import { rateMessage, retrySeconds } from "../api/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";

// Route handlers only. Never send the upstream cookie jar to the browser.
const production = process.env.NODE_ENV === "production";
export const accessName = process.env.JWT_ACCESS_COOKIE || "Ornder_access";
export const refreshName = process.env.JWT_REFRESH_COOKIE || "Ornder_refresh";
const accessOptions = { path: "/", httpOnly: true, secure: production, sameSite: "lax" } as const;
const refreshOptions = { ...accessOptions, path: "/api/", sameSite: "strict" } as const;
const accessLimit = 30 * 60;
const refreshLimit = 14 * 86400;

export type Tokens = { access: string; refresh?: string };
type Renewal = { status: "limited"; seconds: number } | { status: "success"; tokens: Tokens } | { status: "invalid" | "unavailable" };
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: privateHeaders });
}

export function failure(status: number, detail: string, source = "proxy") {
  const response = json({ detail }, status);
  response.headers.set("X-Ornder-Error-Origin", source);
  return response;
}

export function clearSession(response: NextResponse) {
  const expired = { maxAge: 0, expires: new Date(0) };
  response.cookies.set(accessName, "", { ...accessOptions, ...expired });
  response.cookies.set(refreshName, "", { ...refreshOptions, ...expired });
  return response;
}

// A late rejection must not delete a newer rotation or a different login.
export function expired() {
  const response = failure(401, "Session expired. Please log in again.", "session");
  response.headers.set("X-Auth-Session-Expired", "true");
  return response;
}

// Use exp only to shorten persistence. Django authenticates the token.
function lifetime(value: string, cap: number) {
  const parts = value.split(".");
  if (parts.length !== 3 || value.length > 3800 || !parts.every(p => /^[\w-]+$/.test(p))) return 0;
  try {
    const { exp } = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    return Number.isSafeInteger(exp) ? Math.max(0, Math.min(cap, exp - Math.ceil(Date.now() / 1000))) : 0;
  } catch { return 0; }
}

export function accessSeconds(value?: string) {
  return value ? lifetime(value, accessLimit) : 0;
}

export function issued(data: Record<string, unknown>, requirePair = false): Tokens | undefined {
  const { access, refresh } = data;
  if (typeof access !== "string" || !lifetime(access, accessLimit)) return;
  if (refresh === undefined && !requirePair) return { access };
  if (typeof refresh === "string" && lifetime(refresh, refreshLimit)) return { access, refresh };
}

export function persist(response: NextResponse, tokens?: Tokens) {
  if (tokens) {
    response.cookies.set(accessName, tokens.access, { ...accessOptions, maxAge: lifetime(tokens.access, accessLimit) });
    if (tokens.refresh) {
      response.cookies.set(refreshName, tokens.refresh, { ...refreshOptions, maxAge: lifetime(tokens.refresh, refreshLimit) });
    }
  }
  return response;
}

function origin(value?: string) {
  if (!value) throw new Error("Origin missing");
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== "https:" && (production || url.protocol !== "http:")) ||
      (production && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(url.hostname))) {
    throw new Error("Invalid service origin");
  }
  return url;
}

export function djangoUrl(path: string, search = "") {
  const url = origin(process.env.DJANGO_API_URL);
  if (!/^\/(?:api\/?)?$/.test(url.pathname)) throw new Error("Invalid API base");
  url.pathname = "/api/" + path + "/";
  url.search = search;
  return url;
}

export function sameOrigin(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  try {
    const configured = process.env.FRONTEND_URL || (process.env.VERCEL_URL && "https://" + process.env.VERCEL_URL);
    const expected = origin(configured || (!production ? request.nextUrl.origin : undefined));
    if (expected.pathname !== "/") return false;
    const supplied = request.headers.get("origin");
    if (supplied !== null) return supplied === expected.origin;
    return new URL(request.headers.get("referer") || "").origin === expected.origin;
  } catch { return false; }
}

export class TooLarge extends Error {}

export async function bounded(message: Request | Response, limit: number) {
  if (Number(message.headers.get("content-length")) > limit) throw new TooLarge();
  const reader = message.body?.getReader();
  if (!reader) return undefined;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        void reader.cancel().catch(() => {});
        throw new TooLarge();
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function objectBody(message: Request | Response) {
  const bytes = await bounded(message, 128 * 1024);
  if (!bytes?.length) return {};
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new SyntaxError();
  return parsed as Record<string, unknown>;
}

export function authPost(action: string, body: Record<string, unknown>, access?: string) {
  const headers = new Headers({ "Content-Type": "application/json", Accept: "application/json" });
  if (access) headers.set("Authorization", "Bearer " + access);
  return fetch(djangoUrl("auth/" + action), {
    method: "POST", body: JSON.stringify(body), headers, cache: "no-store",
    redirect: "error", signal: AbortSignal.timeout(15000),
  });
}

async function exchange(refresh: string): Promise<Renewal> {
  try {
    const result = await authPost("refresh", { refresh });
    if (result.status === 429) return { status: "limited", seconds: retrySeconds(result.headers.get("retry-after")) };
    if (!result.headers.get("content-type")?.includes("application/json")) return { status: "unavailable" };
    const data = await objectBody(result);
    if (result.status === 401 && (data.detail === "Invalid or expired refresh token." ||
        data.code === "token_not_valid" || data.detail === "No refresh token.")) return { status: "invalid" };
    const tokens = result.ok && issued(data);
    if (tokens) return { status: "success", tokens };
  } catch { /* Network, configuration and malformed responses do not prove expiry. */ }
  return { status: "unavailable" };
}

// Collapse overlapping refreshes for one session in this runtime only.
// Cross-instance serialization needs an atomic exchange on Django.
const inflight = new Map<string, Promise<Renewal>>();
const refreshLimits = new Map<string, number>();
export function renew(refresh: string): Promise<Renewal> {
  const key = createHash("sha256").update(refresh).digest("hex");
  const remaining = (refreshLimits.get(key) ?? 0) - Date.now();
  if (remaining > 0) return Promise.resolve({status:"limited", seconds: Math.ceil(remaining / 1000)});
  refreshLimits.delete(key);
  const current = inflight.get(key);
  if (current) return current;
  const pending = exchange(refresh).then(result => {
    if (result.status === "limited") {
      if (refreshLimits.size >= 4096) {
        for (const [id, expiry] of refreshLimits) if (expiry <= Date.now()) refreshLimits.delete(id);
      }
      if (refreshLimits.size < 4096) refreshLimits.set(key, Date.now() + result.seconds * 1000);
    }
    return result;
  }).finally(() => inflight.delete(key));
  inflight.set(key, pending);
  return pending;
}

export function limited(seconds: number) {
  const response = failure(429, rateMessage, "upstream");
  response.headers.set("Retry-After", String(Math.ceil(seconds)));
  return response;
}

export function renewalFailure(result: Exclude<Renewal,{status:"success"}>) {
  if (result.status === "limited") {
    const response = limited(result.seconds);
    response.headers.set("X-Ornder-Retry-Scope", "refresh");
    return response;
  }
  return result.status === "invalid" ? expired() : failure(503, "Unable to refresh your session. Please try again.");
}

// DRF rejects invalid JWTs during authentication, before entering the view.
export async function rejectedAccess(response: Response) {
  if (response.status !== 401) return false;
  try {
    const data = await objectBody(response.clone());
    return data.code === "token_not_valid" || data.code === "user_not_found" || data.code === "user_inactive";
  } catch { return false; }
}
