import { isIP } from "node:net";
import type { ReactElement } from "react";

import Digest, { type DigestNotification } from "@/emails/digest";
import LoginAlert from "@/emails/login-alert";
import ModerationAction from "@/emails/moderation-action";
import PasswordReset from "@/emails/password-reset";
import VerifyEmail from "@/emails/verify-email";
import Welcome from "@/emails/welcome";

type JsonRecord = Record<string, unknown>;
type RenderTemplate = (props: JsonRecord, origin: string) => ReactElement | null;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string" || value.length > maxLength) return null;
  return value.trim() || null;
}

function parseUrl(value: unknown): URL | null {
  if (typeof value !== "string" || value.length > 2048) return null;

  try {
    const url = new URL(value);
    const localHttpAllowed =
      process.env.NODE_ENV !== "production" &&
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((!localHttpAllowed && url.protocol !== "https:") || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export function getTrustedOrigin(value: unknown): string | undefined {
  return parseUrl(value)?.origin;
}

function readUrl(value: unknown, origin: string): string | null {
  const url = parseUrl(value);
  return url?.origin === origin ? url.href : null;
}

function readNotifications(value: unknown, origin: string): DigestNotification[] | null {
  if (!Array.isArray(value) || value.length > 20) return null;

  const notifications: DigestNotification[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;

    // The calling service supplies privacy-safe summaries. Never pass actor metadata
    // or notification objects through to a template.
    const title = readText(item.title, 120);
    const body = readText(item.body, 300);
    const link = readUrl(item.link, origin);
    if (!title || !body || !link) return null;
    notifications.push({ title, body, link });
  }
  return notifications;
}

const templates = {
  "verify-email": {
    subject: "Verify your Ornder account",
    render(props, origin) {
      const userName = readText(props.userName, 100);
      const verifyUrl = readUrl(props.verifyUrl, origin);
      return userName && verifyUrl ? VerifyEmail({ userName, verifyUrl }) : null;
    },
  },
  "password-reset": {
    subject: "Reset your Ornder password",
    render(props, origin) {
      const userName = readText(props.userName, 100);
      const resetUrl = readUrl(props.resetUrl, origin);
      return userName && resetUrl ? PasswordReset({ userName, resetUrl }) : null;
    },
  },
  welcome: {
    subject: "Welcome to Ornder",
    render(props, origin) {
      const userName = readText(props.userName, 100);
      const appUrl = readUrl(props.appUrl, origin);
      return userName && appUrl ? Welcome({ userName, appUrl }) : null;
    },
  },
  "login-alert": {
    subject: "New login to your Ornder account",
    render(props, origin) {
      const userName = readText(props.userName, 100);
      const ipAddress = readText(props.ipAddress, 45);
      const securityUrl = readUrl(props.securityUrl, origin);
      return userName && ipAddress && isIP(ipAddress) && securityUrl
        ? LoginAlert({ userName, ipAddress, securityUrl })
        : null;
    },
  },
  digest: {
    subject: "Your Ornder digest",
    render(props, origin) {
      const userName = readText(props.userName, 100);
      const appUrl = readUrl(props.appUrl, origin);
      const notifications = readNotifications(props.notifications, origin);
      return userName && appUrl && notifications ? Digest({ userName, appUrl, notifications }) : null;
    },
  },
  "moderation-action": {
    subject: "A moderator took action on your content",
    render(props, origin) {
      const userName = readText(props.userName, 100);
      const action = readText(props.action, 200);
      const appUrl = readUrl(props.appUrl, origin);
      const reason = props.reason;
      if (!userName || !action || !appUrl) return null;
      if (reason !== undefined && (typeof reason !== "string" || reason.length > 1000)) return null;
      return ModerationAction({ userName, action, appUrl, reason: reason?.trim() });
    },
  },
} satisfies Record<string, { subject: string; render: RenderTemplate }>;

export function getTemplate(type: unknown) {
  if (typeof type !== "string" || !Object.hasOwn(templates, type)) return null;
  return templates[type as keyof typeof templates];
}
