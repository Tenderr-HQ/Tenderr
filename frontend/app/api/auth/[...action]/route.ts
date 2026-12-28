import { retrySeconds } from "@/lib/api/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import {
  accessName, authPost, clearSession, failure, issued, json, objectBody, persist,
  privateHeaders, refreshName, rejectedAccess, renew, limited, renewalFailure, sameOrigin, TooLarge, type Tokens,
} from "@/lib/server/session";

const inputs = new Map<string, string[]>([
  ["login", ["email", "password"]],
  ["register", ["full_name", "username", "email", "password", "password_confirm"]],
  ["oauth", ["provider", "id_token"]],
  ["email/verify", ["token"]],
  ["password/reset", ["email"]],
  ["password/reset/confirm", ["token", "new_password", "new_password_confirm"]],
  ["email/resend", []], ["logout", []], ["logout-all", []], ["refresh", []], ["token/verify", []],
]);

function publicUser(value: unknown) {
  if (!value || typeof value !== "object") return;
  const user = value as Record<string, unknown>;
  const { id, email, username, display_name, full_name, is_verified_admin, is_profile_private, is_email_verified } = user;
  if (![id, email, username, display_name, full_name].every(field => typeof field === "string") ||
      !id || !username || ![is_verified_admin, is_profile_private, is_email_verified].every(field => typeof field === "boolean")) return;
  return { id, email, username, display_name, full_name, is_verified_admin, is_profile_private, is_email_verified };
}

// Preserve field names for focus and recovery, never echo credentials or upstream diagnostics.
function rejected(action: string, status: number, data: Record<string, unknown>) {
  if (status >= 500) return failure(status, "Authentication service unavailable.", "upstream");
  if (action === "login") return failure(status, "Invalid email or password.", "upstream");
  if (action === "password/reset/confirm" && (data.token || data.detail === "Invalid or expired token.")) {
    return json({ detail: "Invalid or expired token." }, 400);
  }
  const messages: Record<string, string> = {
    username: "Check your username.", full_name: "Enter a valid name.", email: "Enter a valid email address.",
    password: "Check the password requirements.", password_confirm: "Passwords do not match.",
    new_password: "Check the password requirements.", new_password_confirm: "Passwords do not match.",
  };
  if (action === "register") {
    if (Array.isArray(data.username) && data.username.includes("This username is already taken.")) messages.username = "This username is already taken.";
    if (Array.isArray(data.email) && data.email.includes("This email is already registered.")) messages.email = "This email is already registered.";
  }
  const fields = Object.entries(messages).filter(([key]) => Object.hasOwn(data, key));
  return fields.length ? json(Object.fromEntries(fields.map(([key, value]) => [key, [value]])), status)
    : failure(status, "The request could not be completed.", "upstream");
}

async function signOut(access?: string, refresh?: string) {
  let accepted = false;
  try {
    if (refresh) {
      const result = access ? await authPost("logout", { refresh }, access) : undefined;
      accepted = result?.ok ?? false;
      if (!result || await rejectedAccess(result)) {
        const renewed = await renew(refresh);
        if (renewed.status === "success") {
          accepted = (await authPost("logout", { refresh: renewed.tokens.refresh ?? refresh }, renewed.tokens.access)).ok;
        }
      }
    }
  } catch { /* Local sign-out is independent of upstream availability. */ }
  return clearSession(json({ localLogout: true, upstreamAccepted: accepted }));
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string[] }> }) {
  if (!sameOrigin(request)) return failure(403, "Invalid request origin.");
  const { action: segments } = await context.params;
  const action = segments.join("/");
  const allowed = inputs.get(action);
  if (!allowed || segments.some(part => part.includes("/"))) return failure(404, "Authentication endpoint not found.");

  const access = request.cookies.get(accessName)?.value;
  const refresh = request.cookies.get(refreshName)?.value;
  if (action === "logout") return signOut(access, refresh);
  if (action === "refresh") {
    if (!refresh) return failure(401, "Sign in again.");
    const result = await renew(refresh);
    return result.status === "success" ? persist(json({ success: true }), result.tokens) : renewalFailure(result);
  }

  let body: Record<string, unknown> = {};
  if (allowed.length) {
    if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") || "")) return failure(415, "Expected JSON.");
    try {
      const incoming = await objectBody(request);
      body = Object.fromEntries(allowed.filter(key => typeof incoming[key] === "string").map(key => [key, incoming[key]]));
    } catch (error) {
      return failure(error instanceof TooLarge ? 413 : 400, "Invalid authentication request.");
    }
  }

  const verify = action === "token/verify";
  const authenticated = verify || action === "logout-all" || action === "email/resend";
  let updated: Tokens | undefined;
  try {
    const send = (token?: string) => authPost(action, verify ? { token } : body, authenticated && !verify ? token : undefined);
    let response = authenticated && !access ? undefined : await send(access);
    if (!response || (authenticated && await rejectedAccess(response))) {
      if (!refresh) return failure(401, "Authentication required.");
      const result = await renew(refresh);
      if (result.status !== "success") return renewalFailure(result);
      updated = result.tokens;
      response = await send(updated.access);
    }
    if (response.status === 429) return persist(limited(retrySeconds(response.headers.get("retry-after"))), updated);
    if (!response.ok) {
      const data = await objectBody(response).catch(() => ({}));
      const error = rejected(action, response.status, data);
      return persist(error, updated);
    }
    if (response.status === 204 && action === "email/resend") {
      return persist(new NextResponse(null, { status: 204, headers: privateHeaders }), updated);
    }
    if (response.status === 204 || !response.headers.get("content-type")?.includes("application/json")) throw new Error();
    const data = await objectBody(response);
    if (["login", "register", "oauth"].includes(action)) {
      const tokens = issued(data, true);
      const user = publicUser(data.user);
      if (!tokens || !user) throw new Error();
      return persist(json({ user, email_verification_required: data.email_verification_required === true }), tokens);
    }
    if (!verify && typeof data.detail !== "string") throw new Error();
    if (action === "logout-all") {
      if (response.status !== 200) throw new Error();
      return clearSession(json({ localLogout: true }));
    }
    const result = persist(json({ success: true }), updated);
    return action === "password/reset/confirm" ? clearSession(result) : result;
  } catch {
    return persist(failure(502, "Unable to communicate with the authentication server."), updated);
  }
}
