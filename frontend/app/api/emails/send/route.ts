import { renderEmail } from "@/emails/shared/render";
import { createHash, timingSafeEqual } from "node:crypto";
import { Resend } from "resend";

import { getTrustedOrigin } from "./action-links";
import { getTemplate, isRecord } from "./templates";

const MAX_REQUEST_BYTES = 16 * 1024;
const EMAIL_LOCAL_PART = /^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*$/i;
const EMAIL_DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

type JsonRecord = Record<string, unknown>;

class RequestBodyTooLargeError extends Error {}

function isEmailAddress(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 254 || /\s/.test(value)) return false;
  const [local, domain, extra] = value.split("@");
  return !!domain && extra === undefined && local.length <= 64 &&
    EMAIL_LOCAL_PART.test(local) && EMAIL_DOMAIN.test(domain);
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

  const provided = createHash("sha256").update(authorization.slice("Bearer ".length)).digest();
  const expected = createHash("sha256").update(secret).digest();
  return timingSafeEqual(provided, expected);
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
      void reader.cancel().catch(() => {});
      throw new RequestBodyTooLargeError();
    }
    chunks.push(value);
  }

  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))) as unknown;
}

export async function POST(request: Request) {
  const secret = process.env.EMAIL_SERVICE_SECRET;

  if (!secret?.trim()) {
    return jsonResponse({ error: "Email service is not configured" }, 503);
  }

  if (!isAuthorized(request, secret)) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const sender = process.env.RESEND_FROM_EMAIL?.trim();
  const origin = getTrustedOrigin(process.env.FRONTEND_URL);
  if (!resendApiKey || !sender || !origin) {
    return jsonResponse({ error: "Email service is not configured" }, 503);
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

  if (!isRecord(body) || !isEmailAddress(body.to) || !isRecord(body.props)) {
    return jsonResponse({ error: "Invalid email payload" }, 400);
  }

  const template = getTemplate(body.type);
  if (!template) {
    return jsonResponse({ error: "Unknown template type" }, 400);
  }

  try {
    const email = template.render(body.props, origin);
    if (!email) {
      return jsonResponse({ error: "Invalid template props" }, 400);
    }

    const resend = new Resend(resendApiKey);
    const { data, error } = await resend.emails.send({
      from: sender,
      to: [body.to],
      subject: template.subject,
      html: await renderEmail(email),
    });

    if (error || !data?.id) {
      return jsonResponse({ error: "Failed to send email" }, 502);
    }

    return jsonResponse({ success: true, id: data.id });
  } catch {
    return jsonResponse({ error: "Failed to send email" }, 502);
  }
}
