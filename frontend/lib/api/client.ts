
import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { toApiError } from "./errors";

// All browser requests go through Next.js.
export const API_BASE = "/api/proxy";

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  timeout: 90_000,
  withCredentials: true,
});

// Remove trailing slashes from the browser-facing URL.
// The Next.js proxy will add the slash when forwarding to Django.
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (config.url) {
      const [path, query] = config.url.split("?");
      config.url = path.replace(/\/+$/, "") + (query ? `?${query}` : "");
    }

    return config;
  }
);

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

export function withMultipart() {
  return {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  };
}