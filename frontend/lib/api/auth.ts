
/**
 * auth.ts
 *
 * Client for /api/auth/* — registration, login, OAuth, logout,
 * email verification and password reset.
 *
 * IMPORTANT:
 *
 * This file communicates ONLY with the Next.js authentication
 * routes. It never communicates directly with Django.
 *
 * The Next.js proxy:
 *   - forwards authentication requests to Django
 *   - receives JWT tokens from Django
 *   - stores tokens in httpOnly cookies
 *   - returns safe user information to the browser
 *
 * Frontend JavaScript NEVER accesses JWT tokens.
 * No localStorage. No tokenStore.
 */

import { toApiError } from "./errors";
import axios from "axios";
import { accountChanged, sessionAdapter } from "./session-client";

function resetViewer() {
  accountChanged();
}

// ---------- Axios Client ----------

const authClient = axios.create({
  baseURL: "/api/auth/",
  adapter: sessionAdapter,
  allowAbsoluteUrls: false,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
  timeout: 30_000,
});

// ---------- Types ----------

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  display_name: string;
  full_name: string;
  is_verified_admin: boolean;
  is_profile_private: boolean;
  is_email_verified: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  full_name: string;
  username: string;
  email: string;
  password: string;
  password_confirm: string;
}

export interface OAuthPayload {
  provider: "google" | "apple";
  id_token: string;
}

export interface AuthResponse {
  user: AuthUser;
  email_verification_required?: boolean;
}

// ---------- Registration ----------

/**
 * POST /api/auth/register/
 *
 * Creates a new account.
 *
 * The proxy stores the authentication cookies and returns
 * the user information.
 *
 * The caller should redirect to /verify-email when verification
 * is required.
 */
export async function register(
  payload: RegisterPayload
): Promise<AuthResponse> {
  const { data } = await authClient.post<AuthResponse>(
    "register",
    payload
  );

  resetViewer();
  return data;
}

// ---------- Login ----------

/**
 * POST /api/auth/login/
 *
 * Authenticates a user with email and password.
 *
 * The proxy stores the authentication cookies.
 *
 * The caller should redirect based on email verification:
 *   - Verified: /home
 *   - Not verified: /verify-email
 */
export async function login(
  payload: LoginPayload
): Promise<AuthResponse> {
  const { data } = await authClient.post<AuthResponse>(
    "login",
    payload
  );

  resetViewer();
  return data;
}

// ---------- OAuth ----------

/**
 * POST /api/auth/oauth/
 *
 * Exchanges a Google or Apple ID token for session cookies.
 *
 * Google:
 *   loginWithOAuth({
 *     provider: "google",
 *     id_token: credential
 *   });
 *
 * Apple:
 *   loginWithOAuth({
 *     provider: "apple",
 *     id_token: authorization.id_token
 *   });
 */
export async function loginWithOAuth(
  payload: OAuthPayload
): Promise<AuthResponse> {
  const { data } = await authClient.post<AuthResponse>(
    "oauth",
    payload
  );

  resetViewer();
  return data;
}

// ---------- Logout ----------

/**
 * POST /api/auth/logout/
 *
 * Requests logout through the Next.js proxy.
 *
 * The proxy asks Django to blacklist the refresh token
 * and clears the authentication cookies.
 *
 * The caller should navigate to /login after success.
 */
export async function logout(): Promise<void> {
  return signOut("logout");
}

export async function logoutAll(): Promise<void> {
  return signOut("logout-all");
}

async function signOut(action: "logout" | "logout-all") {
  const { data } = await authClient.post(action);
  if (!data?.localLogout) throw new Error("Local sign-out was not confirmed.");
  resetViewer();
  try { sessionStorage.setItem("ornder:auth-feedback", "logout"); } catch { /* Storage disabled */ }
  window.location.replace("/login");
}

// ---------- Refresh ----------

/**
 * POST /api/auth/refresh/
 *
 * Refreshes the session using the httpOnly refresh cookie.
 *
 * The proxy handles the actual token exchange and cookie
 * rotation. JavaScript never receives the JWT.
 *
 * Normally, the general API proxy handles refresh automatically.
 */
export async function refreshToken(): Promise<void> {
  await authClient.post("refresh");
}

// ---------- Token Verification ----------

/**
 * POST /api/auth/token/verify/
 *
 * Checks whether the current access cookie is valid.
 *
 * The Next.js proxy reads the httpOnly cookie and forwards
 * the token to Django.
 *
 * Returns true when valid, false otherwise.
 */
export async function verifyToken(): Promise<boolean> {
  try {
    await authClient.post("token/verify");
    return true;
  } catch (error) {
    if (toApiError(error).status !== 401) throw error;
    return false;
  }
}

// ---------- Email Verification ----------

/**
 * POST /api/auth/email/verify/
 *
 * Verifies the user's email using the token received
 * from the verification email.
 *
 * After success, refetch the current user information.
 */
export async function verifyEmail(
  token: string
): Promise<void> {
  await authClient.post("email/verify", { token });
}

/**
 * POST /api/auth/email/resend/
 *
 * Resends the email verification link.
 *
 * Requires a signed-in session. A 204 indicates a new email was sent.
 */
export async function resendVerificationEmail(): Promise<"sent" | "already-verified"> {
  const response = await authClient.post("email/resend");
  return response.status === 204 ? "sent" : "already-verified";
}

// ---------- Password Reset ----------

/**
 * POST /api/auth/password/reset/
 *
 * Requests a password reset email.
 *
 * The UI should display a generic success message whether
 * or not the supplied email exists.
 */
export async function requestPasswordReset(
  email: string
): Promise<void> {
  await authClient.post("password/reset", { email });
}

/**
 * POST /api/auth/password/reset/confirm/
 *
 * Completes password reset using the supplied token.
 *
 * The user should log in again after a successful reset.
 */
export async function confirmPasswordReset(payload: {
  token: string;
  new_password: string;
  new_password_confirm: string;
}): Promise<void> {
  await authClient.post("password/reset/confirm", payload);
  resetViewer();
}
