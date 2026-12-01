
/**
 * client.ts
 *
 * Central Axios instance for all Tenderr API requests.
 *
 * AUTHENTICATION:
 * - All browser requests go through the Next.js API proxy.
 * - JWT tokens are stored in httpOnly cookies.
 * - Browser JavaScript never reads or stores JWT tokens.
 * - Next.js handles Bearer tokens, refresh and request retries.
 *
 * ERRORS:
 * - API errors are normalized using toApiError().
 * - Expired sessions redirect to /login.
 */

import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { toApiError } from "./errors";

// All API requests go through Next.js.
export const API_BASE = "/api/proxy/";

// ---------- Axios instance ----------
export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  timeout: 90_000,
  withCredentials: true,
});

// ---------- Request interceptor ----------
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // Authentication is handled by the Next.js server.
    // Never read JWT tokens from localStorage.
    return config;
  }
);

// ---------- Response interceptor ----------
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const apiError = toApiError(error);

    if (
      error.response?.status === 401 &&
      typeof window !== "undefined"
    ) {
      if (window.location.pathname !== "/login") {
        window.location.replace("/login");
      }
    }

    return Promise.reject(apiError);
  }
);

/** Helper for FormData requests (file uploads). */
export function withMultipart() {
  return {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  };
}