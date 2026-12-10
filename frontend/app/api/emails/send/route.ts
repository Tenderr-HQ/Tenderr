import { timingSafeEqual } from "node:crypto";
import { Resend } from "resend";

import VerifyEmail, { type VerifyEmailProps } from "@/emails/verify-email";

export const runtime = "nodejs";

const MAX_REQUEST_BYTES = 16 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type JsonRecord = Record<string, unknown>;

class RequestBodyTooLargeError extends Error {}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonResponse(body: JsonRecord, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isAuthorized(request: Request, secret: string): boolean {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;

  const provided = Buffer.from(authorization.slice("Bearer ".length), "utf8");
  const expected = Buffer.from(secret, "utf8");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function readJsonBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Missing request body");

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    totalBytes += value.byteLength;
    if (totalBytes > MAX_REQUEST_BYTES) {
      await reader.cancel();
      throw new RequestBodyTooLargeError();
    }
    chunks.push(value);
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function isValidVerifyUrl(value: string, configuredFrontendUrl: string): boolean {
  try {
    const url = new URL(value);
    const localHttpAllowed =
      process.env.NODE_ENV !== "production" &&
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1");

    if (url.protocol !== "https:" && !localHttpAllowed) return false;
    if (url.username || url.password) return false;

    if (url.origin !== new URL(configuredFrontendUrl).origin) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

function validateVerifyEmailBody(body: unknown, frontendUrl: string): {
  to: string;
  props: VerifyEmailProps;
} | null {
  if (!isRecord(body) || body.type !== "verify-email" || !isRecord(body.props)) {
    return null;
  }

  const to = body.to;
  const userName = body.props.userName;
  const verifyUrl = body.props.verifyUrl;

  if (
    typeof to !== "string" ||
    to.length > 320 ||
    !EMAIL_PATTERN.test(to) ||
    typeof userName !== "string" ||
    userName.trim().length === 0 ||
    userName.length > 100 ||
    typeof verifyUrl !== "string" ||
    verifyUrl.length > 2048 ||
    !isValidVerifyUrl(verifyUrl, frontendUrl)
  ) {
    return null;
  }

  return {
    to,
    props: { userName: userName.trim(), verifyUrl },
  };
}

export async function POST(request: Request) {
  const secret = process.env.EMAIL_SERVICE_SECRET;
  const resendApiKey = process.env.RESEND_API_KEY;
  const frontendUrl = process.env.FRONTEND_URL;

  if (!secret || !resendApiKey || !frontendUrl) {
    return jsonResponse({ error: "Email service is not configured" }, 503);
  }

  if (!isAuthorized(request, secret)) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return jsonResponse({ error: "Content-Type must be application/json" }, 415);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return jsonResponse({ error: "Request body is too large" }, 413);
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return jsonResponse({ error: "Request body is too large" }, 413);
    }
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  if (isRecord(body) && typeof body.type === "string" && body.type !== "verify-email") {
    return jsonResponse({ error: "Unknown template type" }, 400);
  }

  const payload = validateVerifyEmailBody(body, frontendUrl);
  if (!payload) {
    return jsonResponse({ error: "Invalid verification email payload" }, 400);
  }

  try {
    const resend = new Resend(resendApiKey);
    const email = VerifyEmail(payload.props);
    const { data, error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || "unheard <no-reply@unheard.app>",
      to: [payload.to],
      subject: "Verify your unheard account",
      react: email,
    });

    if (error || !data?.id) {
      return jsonResponse({ error: "Failed to send verification email" }, 502);
    }

    return jsonResponse({ success: true, id: data.id });
  } catch {
    return jsonResponse({ error: "Failed to send verification email" }, 502);
  }
}
