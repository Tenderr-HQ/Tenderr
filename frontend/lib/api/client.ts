
import axios, { AxiosError } from "axios";
import { toApiError } from "./errors";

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

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const sessionExpired =
      error.response?.headers?.["x-auth-session-expired"] === "true";

    if (
      sessionExpired &&
      typeof window !== "undefined" &&
      window.location.pathname !== "/login"
    ) {
      try { sessionStorage.setItem("ornder:auth-feedback", "expired"); } catch { /* Storage disabled */ }
      window.location.replace("/login");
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
