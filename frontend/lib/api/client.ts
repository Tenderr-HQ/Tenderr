
import axios, { AxiosError } from "axios";
import { requireLogin, sessionAdapter } from "./session-client";
import { toApiError } from "./errors";
import { defer, rateScope } from "./rate-limit";

export const API_BASE = "/api/proxy";

export const apiClient = axios.create({
  baseURL: API_BASE,
  adapter: sessionAdapter,
  allowAbsoluteUrls: false,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  timeout: 90_000,
  withCredentials: true,
});

// Next canonicalizes without a trailing slash. Django receives its slash at the server boundary.
apiClient.interceptors.request.use(config => {
  if (config.url) config.url = config.url.replace(/\/+([?]|$)/, "$1");
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const normalized = toApiError(error);
    // The session adapter normally records this. Also cover raw Axios failures
    // from an overridden transport before interpreting any session headers.
    if (normalized.isRateLimited) {
      if (error.response?.status === 429 && normalized.retryAfter) {
        defer(rateScope(API_BASE, error.config?.url ?? ""), normalized.retryAfter);
      }
      return Promise.reject(normalized);
    }
    const sessionExpired = normalized.status === 401 &&
      error.response?.headers?.["x-auth-session-expired"] === "true";
    if (normalized.status === 403 && error.response?.headers?.["x-ornder-verification-required"] === "true" &&
        typeof window !== "undefined" && location.pathname !== "/verify-email") {
      window.dispatchEvent(new Event("ornder:session-expired"));
      window.location.replace("/verify-email");
    }
    if (sessionExpired && typeof window !== "undefined") {
      window.dispatchEvent(new Event("ornder:session-expired"));
      requireLogin(error.response?.headers?.["x-ornder-session-missing"] !== "true");
    }

    return Promise.reject(normalized);
  }
);

export function withMultipart() {
  return {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  };
}
