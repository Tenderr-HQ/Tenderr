/**
 * errors.ts
 *
 * DRF returns errors in several shapes:
 *   - {detail: "Not found."}                    — simple message
 *   - {field: ["This field is required."]}      — field validation
 *   - {non_field_errors: ["Passwords don't match."]}
 *   - {detail: "You already reported this.", report_id: "..."}
 *
 * Every API function in this codebase throws ApiError.
 * The UI catches it and renders `error.message` — no
 * raw DRF payload ever leaks to the user.
 */
import { retrySeconds, rateMessage } from "./rate-limit";
import axios, { AxiosError } from 'axios';

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string[]>;
  raw: unknown;
  retryAfter?: number;

  constructor(opts: {
    message: string;
    status: number;
    code?: string;
    fields?: Record<string, string[]>;
    raw?: unknown;
    retryAfter?: number;
  }) {
    super(opts.message);
    this.name = 'ApiError';
    this.status = opts.status;
    this.code = opts.code ?? 'unknown';
    this.fields = opts.fields ?? {};
    this.raw = opts.raw;
    this.retryAfter = opts.retryAfter;
  }

  /** True for 401 — triggers the login redirect. */
  get isUnauthenticated(): boolean {
    return this.status === 401;
  }

  /** True for 403 — user is logged in but not allowed. */
  get isForbidden(): boolean {
    return this.status === 403;
  }

  /** True for 404 — resource gone. */
  get isNotFound(): boolean {
    return this.status === 404;
  }

  /** True for 429 — rate-limited. */
  get isRateLimited(): boolean {
    return this.status === 429;
  }
}

// No implicit retry at the transport layer. Only safe read owners opt in.
export function transientReadDelay(error: unknown, failures: number, baseMs: number, maxRetries: number) {
  if (!(error instanceof ApiError) || failures > maxRetries || failures < 1) return null;
  if (error.code !== "network" && ![500, 502, 503, 504].includes(error.status)) return null;
  return Math.min(300000, baseMs * 2 ** (failures - 1));
}

const fallback = "Something went wrong. Please try again.";

// Reject technical diagnostics and sensitive values before they reach a live region.
const unsafeParts = [
  /[<>{}\r\n]|traceback|exception|\bat \S+\s*\(|\b(?:sql|select .* from|django|undefined|null|TypeError|Internal Server Error)\b/i,
  /bearer|authorization|secret|cookie|token|api[_ -]?key|(?:session|refresh|access)[_-]?id\b/i,
  /(?:password|credentials?|auth|key|passwd|pwd)\s*[:=]|[\w-]{36,}|@[\w.-]+\.[a-z]+/i,
  /https?:\/\/|localhost|[A-Z]:\\|\/(?:etc|opt|tmp|srv|usr|home|var)\/|\b(?:\d{1,3}\.){3}\d{1,3}\b/i,
];

export function safeMessage(text: string, otherwise = fallback): string {
  if (typeof text !== "string" || !text.trim() || text.length > 320) return otherwise;
  return unsafeParts.some(pattern => pattern.test(text)) ? otherwise : text.trim();
}

const responses: Record<number, string> = {
  400: "Check your entries and try again.",
  401: "Please sign in again.",
  403: "You don't have permission to do that.",
  404: "This item could not be found.",
  409: "This change conflicts with an existing record.",
  422: "Check your entries and try again.",
  429: rateMessage,
};

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (axios.isCancel(error)) return new ApiError({ status: 0, code: "cancelled", message: "Request cancelled." });
  // Network error (no response)
  if (axios.isAxiosError(error) && !error.response) {
    return new ApiError({
      message: ["ECONNABORTED", "ETIMEDOUT"].includes(error.code ?? "")
        ? "The request timed out. Please try again."
        : "Cannot reach the server. Check your connection.",
      status: 0,
      code: 'network',

    });
  }

  // Axios error with response
  if (axios.isAxiosError(error)) {
    const axErr = error as AxiosError<Record<string, unknown>>;
    const status = axErr.response?.status ?? 500;
    const data = axErr.response?.data ?? {};

    const defaultMessage = responses[status] ?? fallback;
    if (status === 429) {
      const seconds = retrySeconds(axErr.response?.headers?.["retry-after"]);
      return new ApiError({ status, message: defaultMessage, retryAfter: seconds });
    }
    const describe = (value: string) => [400, 403, 404, 409, 422].includes(status)
      ? safeMessage(value, defaultMessage) : defaultMessage;

    // DRF simple detail
    if (typeof data === 'object' && 'detail' in data && typeof data.detail === 'string') {
      return new ApiError({
        message: describe(data.detail), status, raw: data,
        code: data.detail === "Invalid or expired token." ? "invalid_token" : undefined,
      });
    }

    if (typeof data !== "object" || Array.isArray(data)) {
      return new ApiError({ status, message: defaultMessage, raw: data });
    }

    // DRF field errors
    const fields: Record<string, string[]> = {};
    let firstMessage = '';
    for (const [key, value] of Object.entries(data)) {
      if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
        fields[key] = value as string[];
        if (!firstMessage && !/token|secret|credential|cookie|authorization|api.?key/i.test(key)) {
          firstMessage = (value as string[])[0];
        }
      }
    }
    if (Object.keys(fields).length) {
      return new ApiError({ message: describe(firstMessage), status, fields, raw: data });
    }

    // Fallback
    return new ApiError({
      message: defaultMessage,
      status,
      raw: data,
    });
  }

  // Non-axios error
  return new ApiError({
    message: fallback,
    status: 500,

  });
}