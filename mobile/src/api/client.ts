import { apiRoot } from "../config";
import {
  create,
  isCancel,
  isAxiosError,
  type AxiosAdapter,
  type Method,
} from "axios";
import { retrySeconds } from "./retry";
import type { Paginated } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
export const cancelled = () => new ApiError(0, "Request cancelled.");
export const invalid = () => new ApiError(0, "Unexpected server response.");

export function createClient(baseURL?: string, adapter?: AxiosAdapter) {
  const trusted = apiRoot(baseURL);
  const http = create({
    baseURL: trusted,
    allowAbsoluteUrls: false,
    adapter,
    timeout: 20000,
    withCredentials: false,
    maxRedirects: 0,
    headers: { Accept: "application/json" },
  });
  let until = 0;
  const pending = new Map<string, Promise<unknown>>();
  let generation = 0;
  let controller = new AbortController();

  function reset() {
    generation++;
    controller.abort();
    controller = new AbortController();
    pending.clear();
  }

  async function request<T>(
    method: Method,
    path: string,
    data?: unknown,
    token?: string,
    signal?: AbortSignal,
  ): Promise<T> {
    if (!trusted)
      throw new ApiError(0, "Configure the Django API URL before signing in.");
    // Only accept relative, trailing-slash Django routes. Never forward a bearer to a pagination URL.
    if (
      /[\\\s]/.test(path) ||
      !/^(?:[a-zA-Z0-9_.-]+\/)+(?:\?[^#]*)?$/.test(path) ||
      /(^|\/)\.{1,2}\//.test(path) ||
      new URL(path, trusted).origin !== new URL(trusted).origin
    )
      throw new ApiError(0, "Invalid API path.");
    const remaining = Math.ceil((until - Date.now()) / 1000);
    if (remaining > 0)
      throw new ApiError(429, "Please wait before trying again.", remaining);
    const epoch = generation;
    const shared = method === "GET" && !signal;
    const key = (token ? "member:" : "public:") + path;
    if (shared && pending.has(key)) return pending.get(key) as Promise<T>;
    const lifetime = controller.signal;
    const local = new AbortController();
    const abort = () => local.abort();
    if (signal?.aborted) throw cancelled();
    lifetime.addEventListener("abort", abort);
    signal?.addEventListener("abort", abort);
    const task = http
      .request<T>({
        method,
        url: path,
        data,
        signal: local.signal,
        headers: {
          ...(token && { Authorization: "Bearer " + token }),
          ...(typeof FormData !== "undefined" &&
            data instanceof FormData && {
              "Content-Type": "multipart/form-data",
            }),
        },
      })
      .then((response) => {
        if (epoch !== generation) throw cancelled();
        return response.data;
      })
      .catch((error: unknown) => {
        if (epoch !== generation || local.signal.aborted || isCancel(error))
          throw cancelled();
        const response = isAxiosError(error) ? error.response : undefined;
        const status = response?.status ?? 0;
        if (status === 429) {
          const seconds = retrySeconds(response?.headers["retry-after"]);
          until = Math.max(until, Date.now() + seconds * 1000);
          throw new ApiError(429, "Please wait before trying again.", seconds);
        }
        const detail = response?.data?.detail;
        if (
          status === 403 &&
          typeof detail === "string" &&
          detail.startsWith("Please verify your email address")
        )
          throw new VerificationRequired();
        if (status === 400 && path === "auth/login/")
          throw new ApiError(status, "Invalid email or password.");
        if (
          status === 400 &&
          (path === "auth/email/verify/" ||
            path === "auth/password/reset/confirm/")
        )
          throw new ApiError(
            status,
            "This link is invalid or expired. Request a new one.",
          );
        if (status === 400 && path === "auth/register/") {
          if (response?.data?.email)
            throw new ApiError(
              status,
              "Check your email address or sign in if already registered.",
            );
          if (response?.data?.username)
            throw new ApiError(status, "Choose a different username.");
        }
        if (status === 409 && path.endsWith("/letters/"))
          throw new ApiError(status, "You already sent a letter on this post.");
        throw new ApiError(
          status,
          status === 401
            ? "Sign in again or check your credentials."
            : status === 403
              ? "This action is unavailable."
              : status === 400
                ? "Check the information you entered."
                : "Unable to complete the request. Check your connection and try again.",
        );
      })
      .finally(() => {
        lifetime.removeEventListener("abort", abort);
        signal?.removeEventListener("abort", abort);
        if (shared && generation === epoch) pending.delete(key);
      });
    if (shared) pending.set(key, task);
    return task;
  }
  return { request, reset };
}
export class VerificationRequired extends ApiError {
  constructor() {
    super(403, "Please verify your email address.");
  }
}

export async function* pages<T>(get: (page: number) => Promise<Paginated<T>>) {
  for (let page = 1; ; page++) {
    const result = await get(page);
    if (!Array.isArray(result?.results)) throw invalid();
    yield result.results;
    if (!result.next) return;
    if (!result.results.length || typeof result.next !== "string")
      throw invalid();
  }
}
