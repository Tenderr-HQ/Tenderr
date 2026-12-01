
/**
 * auth.ts
 *
 * Client for the Next.js /api/auth/* routes.
 *
 * AUTHENTICATION:
 * - JWT tokens are stored in httpOnly cookies by Next.js.
 * - Browser JavaScript never reads or stores JWT tokens.
 * - Authentication requests do not use the general API proxy.
 */

import axios, { AxiosError } from "axios";
import { toApiError } from "./errors";

import type {
  LoginPayload,
  OAuthPayload,
  RegisterPayload,
  TokenPair,
} from "./types";

// ---------- Auth client ----------

const authClient = axios.create({
  baseURL: "/api/auth/",
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  timeout: 90_000,
  withCredentials: true,
});

// ---------- Response types ----------

// The server stores access and refresh tokens in httpOnly cookies.
// They are deliberately excluded from the browser response.
export type AuthResponse = Omit<
  TokenPair,
  "access" | "refresh"
> & {
  email_verification_required?: boolean;
};

// ---------- Error handling ----------

function handleAuthError(error: unknown): never {
  throw toApiError(error as AxiosError);
}

// ---------- Register ----------

/**
 * POST /api/auth/register/
 *
 * Creates an account and stores authentication cookies.
 * The backend also sends the verification email.
 */
export async function register(
  payload: RegisterPayload
): Promise<AuthResponse> {
  try {
    const { data } = await authClient.post<AuthResponse>(
      "register/",
      payload
    );

    return data;
  } catch (error) {
    handleAuthError(error);
  }
}

// ---------- Login ----------

/**
 * POST /api/auth/login/
 *
 * Authenticates using email and password.
 * Next.js stores the returned JWTs in httpOnly cookies.
 */
export async function login(
  payload: LoginPayload
): Promise<AuthResponse> {
  try {
    const { data } = await authClient.post<AuthResponse>(
      "login/",
      payload
    );

    return data;
  } catch (error) {
    handleAuthError(error);
  }
}

// ---------- OAuth ----------

/**
 * POST /api/auth/oauth/
 *
 * Exchanges a Google or Apple id_token for Tenderr authentication.
 */
export async function loginWithOAuth(
  payload: OAuthPayload
): Promise<AuthResponse> {
  try {
    const { data } = await authClient.post<AuthResponse>(
      "oauth/",
      payload
    );

    return data;
  } catch (error) {
    handleAuthError(error);
  }
}

// ---------- Logout ----------

/**
 * POST /api/auth/logout/
 *
 * Next.js reads the refresh token from its httpOnly cookie
 * and sends it to Django for blacklisting.
 *
 * Next.js clears the authentication cookies after successful logout.
 */
export async function logout(): Promise<void> {
  try {
    await authClient.post("logout/", {});
  } catch (error) {
    handleAuthError(error);
  }
}

// ---------- Refresh token ----------

/**
 * POST /api/auth/token/refresh/
 *
 * Refreshes the session using the httpOnly refresh cookie.
 * Next.js updates the cookies automatically.
 *
 * No token is returned to browser JavaScript.
 */
export async function refreshToken(): Promise<void> {
  try {
    await authClient.post("token/refresh/", {});
  } catch (error) {
    handleAuthError(error);
  }
}

// ---------- Verify token ----------

/**
 * POST /api/auth/token/verify/
 *
 * Checks whether the supplied access token is valid.
 */
export async function verifyToken(
  token: string
): Promise<boolean> {
  try {
    await authClient.post("token/verify/", { token });
    return true;
  } catch {
    return false;
  }
}

// ---------- Email verification ----------

/**
 * POST /api/auth/email/verify/
 *
 * Verifies the user's email using the verification token.
 */
export async function verifyEmail(
  token: string
): Promise<void> {
  try {
    await authClient.post("email/verify/", { token });
  } catch (error) {
    handleAuthError(error);
  }
}

// ---------- Password reset request ----------

/**
 * POST /api/auth/password/reset/
 *
 * Requests a password-reset email.
 */
export async function requestPasswordReset(
  email: string
): Promise<void> {
  try {
    await authClient.post("password/reset/", { email });
  } catch (error) {
    handleAuthError(error);
  }
}

// ---------- Password reset confirmation ----------

/**
 * POST /api/auth/password/reset/confirm/
 *
 * Resets the user's password.
 */
export async function confirmPasswordReset(payload: {
  token: string;
  new_password: string;
  new_password_confirm: string;
}): Promise<void> {
  try {
    await authClient.post("password/reset/confirm/", payload);
  } catch (error) {
    handleAuthError(error);
  }
}