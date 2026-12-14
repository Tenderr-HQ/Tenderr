"use client";

import { toast as sonner } from "sonner";
import { safeMessage, toApiError } from "./api/errors";

const durations = { success: 3000, info: 4000, warning: 5000, error: 6000, loading: Infinity };
type Kind = keyof typeof durations;
type Id = string | number;

function notify(kind: Kind, text: string, id?: Id) {
  const message = safeMessage(text);
  return sonner[kind](message, { id: id ?? kind + ":" + message, duration: durations[kind] });
}

export const toast = {
  success: (text: string, id?: Id) => notify("success", text, id),
  info: (text: string, id?: Id) => notify("info", text, id),
  warning: (text: string, id?: Id) => notify("warning", text, id),
  error: (text: string, id?: Id) => notify("error", text, id),
  loading: (text: string, id?: Id) => notify("loading", text, id),
  apiError: (cause: unknown, id?: Id) => notify("error", toApiError(cause).message, id),
  update: (id: Id, kind: Kind, text: string) => notify(kind, text, id),
  dismiss: sonner.dismiss,
  async promise<T>(operation: Promise<T>, messages: { loading: string; success: string; error?: string }, id?: Id) {
    const key = notify("loading", messages.loading, id);
    try {
      const result = await operation;
      notify("success", messages.success, key);
      return result;
    } catch (cause) {
      notify("error", messages.error ?? toApiError(cause).message, key);
      throw cause;
    }
  },
};

export function focusInvalid(field: HTMLElement | null) {
  if (!field) return;
  field.setAttribute("aria-invalid", "true");
  field.addEventListener("input", () => field.removeAttribute("aria-invalid"), { once: true });
  field.focus();
}

// Keep the page's retry and empty-state logic separate from presentation.
export function reportFailure(setError: (message: string) => void, message: string) {
  setError(message);
  toast.error(message);
}
