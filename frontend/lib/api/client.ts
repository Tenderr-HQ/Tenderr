
import axios, { AxiosError } from "axios";
import { requireLogin, sessionAdapter } from "./session-client";
import { toApiError } from "./errors";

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
    const sessionExpired =
      error.response?.headers?.["x-auth-session-expired"] === "true";

    if (axios.isCancel(error)) return Promise.reject(error);
    if (error.response?.headers?.["x-ornder-verification-required"] === "true" &&
        typeof window !== "undefined" && location.pathname !== "/verify-email") {
      window.location.replace("/verify-email");
    }
    if (sessionExpired && typeof window !== "undefined") {
      requireLogin(error.response?.headers?.["x-ornder-session-missing"] !== "true");
    }

    return Promise.reject(toApiError(error));
  }
);

export function withMultipart() {
  return {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  };
}
