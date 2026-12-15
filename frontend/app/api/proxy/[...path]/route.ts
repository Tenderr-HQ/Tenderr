import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  accessName, accessSeconds, bounded, djangoUrl, expired, failure, objectBody, persist, privateHeaders,
  refreshName, rejectedAccess, renew, renewalFailure, sameOrigin, TooLarge, type Tokens,
} from "@/lib/server/session";

const namespaces = new Set(["accounts", "posts", "communities", "moderation", "notifications", "settings"]);
const uploadLimit = 51 * 1024 * 1024; // 50 MiB community media plus multipart framing

// Collapse only simultaneous checks. Never reuse an old verification decision.
const checks = new Map<string, Promise<Response | null>>();

async function checkViewer(token: string) {
  const result = await fetch(djangoUrl("accounts/me"), {
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!result.ok) return result;
  const me = await objectBody(result);
  if (!me.id || typeof me.is_email_verified !== "boolean") throw new Error("Invalid session response");
  if (me.is_email_verified) return null;
  return Response.json({ detail: "Verify your email to continue.", code: "verification_required" }, {
    status: 403, headers: { "X-Ornder-Verification-Required": "true" },
  });
}

async function verificationBlock(token: string) {
  const key = createHash("sha256").update(token).digest("hex");
  let check = checks.get(key);
  if (!check) {
    check = checkViewer(token).finally(() => checks.delete(key));
    checks.set(key, check);
  }
  return (await check)?.clone();
}

async function handleProxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { method } = request;
  const read = method === "GET" || method === "HEAD";
  if (!read && !sameOrigin(request)) return failure(403, "Invalid request origin.");
  const { path } = await context.params;
  if (!namespaces.has(path[0]) || path.some(part =>
    !part || part === "." || part === ".." || /[%/\\?#\u0000-\u001f\u007f]/.test(part))) {
    return failure(404, "API endpoint not found.");
  }

  let url: URL;
  try {
    url = djangoUrl(path.map(encodeURIComponent).join("/"), request.nextUrl.search);
  } catch { return failure(500, "API server is not configured."); }

  const type = request.headers.get("content-type");
  let body: Uint8Array<ArrayBuffer> | undefined;
  try {
    if (!read) body = await bounded(request, type?.startsWith("multipart/form-data") ? uploadLimit : 2 * 1024 * 1024);
  } catch (error) {
    return error instanceof TooLarge ? failure(413, "Upload too large.") : failure(400, "Unable to read request.");
  }

  const access = request.cookies.get(accessName)?.value;
  const refresh = request.cookies.get(refreshName)?.value;
  const sessionCheck = method === "GET" && path.join("/") === "accounts/me";
  if (!access && !refresh) {
    const response = expired();
    response.headers.set("X-Ornder-Session-Missing", "true");
    return response;
  }

  async function send(token?: string) {
    if (!token) return expired();
    if (!sessionCheck) {
      const block = await verificationBlock(token);
      if (block) return block;
    }
    const headers = new Headers({ Accept: "application/json" });
    if (type && body) headers.set("Content-Type", type);
    if (token) headers.set("Authorization", "Bearer " + token);
    return fetch(url, {
      method, body, headers, cache: "no-store", redirect: "manual",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60000)]),
    });
  }

  let updated: Tokens | undefined;
  try {
    if (!access && refresh) {
      const result = await renew(refresh);
      if (result.status !== "success") return renewalFailure(result.status);
      updated = result.tokens;
    }
    let upstream = await send(updated?.access ?? access);
    if (access && await rejectedAccess(upstream)) {
      if (!refresh) return expired();
      const result = await renew(refresh);
      if (result.status !== "success") return renewalFailure(result.status);
      updated = result.tokens;
      await upstream.body?.cancel();
      upstream = await send(updated.access);
    }
    const { status } = upstream;
    if (status === 401 && (sessionCheck || !access && !updated || await rejectedAccess(upstream))) return expired();
    if (status >= 500) return persist(failure(status, "The API server could not complete this request.", "upstream"), updated);
    if (status >= 300 && status < 400) return persist(failure(502, "Unexpected API redirect."), updated);

    const headers = new Headers(privateHeaders);
    const retryAfter = upstream.headers.get("retry-after");
    if (status === 429 && retryAfter && /^\d+$/.test(retryAfter)) headers.set("Retry-After", retryAfter);
    if (status === 403 && upstream.headers.get("X-Ornder-Verification-Required") === "true") {
      headers.set("X-Ornder-Verification-Required", "true");
    }
    const seconds = accessSeconds(updated?.access ?? access);
    if (seconds) headers.set("X-Ornder-Access-For", String(seconds));
    const empty = method === "HEAD" || status === 204 || status === 205;
    if (!empty) {
      const contentType = upstream.headers.get("content-type") || "";
      if (!/^application\/(?:[\w.+-]+\+)?json(?:;|$)/i.test(contentType)) {
        return persist(failure(502, "Unexpected API response."), updated);
      }
      headers.set("Content-Type", "application/json");
    }
    return persist(new NextResponse(empty ? null : upstream.body, { status, headers }), updated);
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return persist(failure(timeout ? 504 : 502, "Unable to reach the API server."), updated);
  }
}

export {
  handleProxy as GET, handleProxy as HEAD, handleProxy as POST,
  handleProxy as PUT, handleProxy as PATCH, handleProxy as DELETE,
};
