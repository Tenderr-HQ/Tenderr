import { NextRequest, NextResponse } from "next/server";
import {
  accessName, accessSeconds, bounded, djangoUrl, expired, failure, persist, privateHeaders,
  refreshName, rejectedAccess, renew, renewalFailure, sameOrigin, TooLarge, type Tokens,
} from "@/lib/server/session";

const namespaces = new Set(["accounts", "posts", "communities", "moderation", "notifications", "settings"]);
const uploadLimit = 51 * 1024 * 1024; // 50 MiB community media plus multipart framing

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
  const sessionCheck = path.join("/") === "accounts/me";
  if (!access && !refresh && (sessionCheck || !read)) {
    const response = expired();
    response.headers.set("X-Ornder-Session-Missing", "true");
    return response;
  }

  function send(token?: string) {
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
