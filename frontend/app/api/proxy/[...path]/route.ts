import { belongsToProfile, discoverable, isPublicProfile, protectRelationships, publicResults } from "@/lib/api/profile-privacy";
import { maskContent } from "@/lib/api/content-privacy";
import { protectNotification } from "@/lib/api/notification-privacy";
import { retrySeconds } from "@/lib/api/rate-limit";
import { viewerResponse, userLimit, recordLimit } from "@/lib/server/viewer";
import { NextRequest, NextResponse } from "next/server";
import {
  accessName, accessSeconds, bounded, djangoUrl, expired, failure, objectBody, persist, privateHeaders,
  refreshName, rejectedAccess, renew, limited, renewalFailure, sameOrigin, TooLarge, type Tokens,
} from "@/lib/server/session";

const namespaces = new Set(["accounts", "posts", "communities", "moderation", "notifications", "settings"]);
const uploadLimit = 51 * 1024 * 1024; // 50 MiB community media plus multipart framing

async function verificationBlock(token: string) {
  const result = await viewerResponse(token);
  if (!result.ok) return result;
  const me = await objectBody(result);
  if (!me.id || typeof me.is_email_verified !== "boolean") throw new Error("Invalid session response");
  if (me.is_email_verified) return null;
  return Response.json({ detail: "Verify your email to continue.", code: "verification_required" }, {
    status: 403, headers: { "X-Ornder-Verification-Required": "true" },
  });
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

  // These exact Django handlers require IsAuthenticated AND IsEmailVerified.
  // Other routes, including public reads, still need the proxy preflight.
  const endpoint = path.join("/");
  const profile = read && path[0] === "accounts" && path[1] === "profile";
  const unavailable = () => failure(404, "Profile not available");
  const profilePosts = profile && path.length === 4 && path[3] === "posts";
  if (profile && ((!profilePosts && path.length !== 3) || method === "HEAD")) return unavailable();
  const verifiedByDjango =
    (endpoint === "notifications/preferences" && ["GET","PATCH"].includes(method)) ||
    (method === "DELETE" && /^notifications\/\d+$/.test(endpoint)) ||
    (method === "POST" && (/^notifications\/(read-all|\d+\/read)$/.test(endpoint) ||
      /^posts\/[a-f0-9-]+\/(react|save|letters)$/.test(endpoint) ||
      endpoint === "accounts/me/username" ||
      /^communities\/[\w-]+\/(?:join|leave|discussions\/create)$/.test(endpoint) ||
      /^accounts\/[\w.-]+\/stand-with$/.test(endpoint)));

  async function send(token?: string) {
    if (!token) return expired();
    const blocked = userLimit(token);
    if (blocked) return blocked;
    if (sessionCheck && !url.search) return viewerResponse(token);
    if (!sessionCheck && !verifiedByDjango) {
      const block = await verificationBlock(token);
      if (block) return block;
    }
    const headers = new Headers({ Accept: "application/json" });
    if (type && body) headers.set("Content-Type", type);
    if (token) headers.set("Authorization", "Bearer " + token);
    if (profilePosts) {
      const profileUrl = djangoUrl("accounts/profile/" + encodeURIComponent(path[2]));
      const check = await fetch(profileUrl, {
        headers, cache: "no-store", redirect: "manual",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
      });
      if (check.status !== 200) return check;
      if (!isPublicProfile(await check.json(), path[2])) return unavailable();
    }
    return fetch(url, {
      method, body, headers, cache: "no-store", redirect: "manual",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60000)]),
    });
  }

  let updated: Tokens | undefined;
  try {
    if (!access && refresh) {
      const result = await renew(refresh);
      if (result.status !== "success") return renewalFailure(result);
      updated = result.tokens;
    }
    let upstream = await send(updated?.access ?? access);
    if (access && await rejectedAccess(upstream)) {
      if (!refresh) return expired();
      const result = await renew(refresh);
      if (result.status !== "success") return renewalFailure(result);
      updated = result.tokens;
      await upstream.body?.cancel();
      upstream = await send(updated.access);
    }
    const { status } = upstream;
    if (status === 401 && (sessionCheck || !access && !updated || await rejectedAccess(upstream))) return expired();
    if (status >= 500) return persist(failure(status, "The API server could not complete this request.", "upstream"), updated);
    if (status >= 300 && status < 400) return persist(failure(502, "Unexpected API redirect."), updated);

    const headers = new Headers(privateHeaders);
    if (status === 429) {
      const credential = updated?.access ?? access;
      if (credential) recordLimit(credential, upstream);
      return persist(limited(retrySeconds(upstream.headers.get("retry-after"))), updated);
    }
    if (verifiedByDjango && status === 403) {
      const denial = await objectBody(upstream.clone()).catch(() => null);
      if (denial?.detail === "Please verify your email address to continue.") {
        headers.set("X-Ornder-Verification-Required", "true");
      }
    }
    if (status === 403 && upstream.headers.get("X-Ornder-Verification-Required") === "true") {
      headers.set("X-Ornder-Verification-Required", "true");
    }
    const seconds = accessSeconds(updated?.access ?? access);
    if (seconds) headers.set("X-Ornder-Access-For", String(seconds));
    if (profile && !headers.has("X-Ornder-Verification-Required")) {
      if (status === 403 || status === 404) return persist(unavailable(), updated);
      if (status === 200) {
        const data = await upstream.json();
        if (profilePosts) {
          if (!Array.isArray(data?.results)) return persist(failure(502, "Invalid post list."), updated);
          if (data.next) {
            const next = new URL(data.next, url);
            const expected = Number(url.searchParams.get("page") ?? 1) + 1;
            if (next.origin !== url.origin || next.pathname !== url.pathname || next.username || next.password ||
                next.searchParams.get("page") !== String(expected)) {
              return persist(failure(502, "Invalid profile pagination."), updated);
            }
          }
          data.results = data.results.filter((row: Parameters<typeof belongsToProfile>[0]) => belongsToProfile(row, path[2]));
          return persist(NextResponse.json(maskContent(data), { headers }), updated);
        }
        if (!isPublicProfile(data, path[2])) return persist(unavailable(), updated);
        return persist(NextResponse.json(data, { headers }), updated);
      }
      if (status < 300) return persist(unavailable(), updated);
    }
    const empty = method === "HEAD" || status === 204 || status === 205;
    if (!empty) {
      const contentType = upstream.headers.get("content-type") || "";
      if (!/^application\/(?:[\w.+-]+\+)?json(?:;|$)/i.test(contentType)) {
        return persist(failure(502, "Unexpected API response."), updated);
      }
      headers.set("Content-Type", "application/json");
    }
    if (!empty && upstream.ok) {
      if (endpoint === "accounts/search") {
        return persist(NextResponse.json(publicResults(await upstream.json()), { headers }), updated);
      }
      if (endpoint === "posts/explore/search" || endpoint === "posts/explore/users") {
        const data = await upstream.json();
        if (data.users) {
          data.users = Array.isArray(data.users) ? data.users.filter(discoverable) : publicResults(data.users);
        }
        return persist(NextResponse.json(maskContent(data), { headers }), updated);
      }
      if (/^accounts\/(me\/(stand-with|companions(\/pending)?)|blocks|[^/]+\/companion|companions\/[^/]+\/(accept|decline))$/.test(endpoint)) {
        return persist(NextResponse.json(protectRelationships(await upstream.json()), { headers, status }), updated);
      }
    }
    if (endpoint === "notifications" && method === "GET" && status === 200) {
      const page = await upstream.json();
      if (!Array.isArray(page?.results)) return persist(failure(502, "Invalid notification page."), updated);
      return persist(NextResponse.json({ ...page, results: page.results.map(protectNotification) }, { headers }), updated);
    }
    if (endpoint === "posts" && method === "GET" && status === 200 && url.searchParams.get("tab") === "for_you") {
      const page = await upstream.json();
      const seed = upstream.headers.get("X-Feed-Seed");
      if (seed) headers.set("X-Feed-Seed", seed);
      if (page.next) {
        const next = new URL(page.next, url);
        const expected = Number(url.searchParams.get("page") ?? 1) + 1;
        if (next.origin !== url.origin || next.pathname !== url.pathname ||
            next.username || next.password || next.searchParams.get("page") !== String(expected)) {
          return persist(failure(502, "Invalid feed pagination."), updated);
        }
      }
      return persist(NextResponse.json(maskContent(page), { headers }), updated);
    }
    if (!empty && status < 300 && (["posts", "communities", "moderation"].includes(path[0]) ||
        (path[0] === "accounts" && path.includes("posts")))) {
      return persist(NextResponse.json(maskContent(await upstream.json()), { status, headers }), updated);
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
