// Only deadlines and a non-credential account partition are shared across tabs.
const prefix = "ornder:retry:";
const memory = new Map<string, number>();
let partition = "current";

export const fallbackSeconds = 60;

export function retrySeconds(header: unknown, now = Date.now()) {
  const text = String(header ?? "").trim();
  if (/^\d+$/.test(text)) {
    const seconds = Number(text);
    return Number.isSafeInteger(seconds * 1000) ? Math.max(1, seconds) : Number.MAX_SAFE_INTEGER / 1000;
  }
  // Date.parse alone accepts malformed delays such as "-1" and "1.5".
  const httpDate = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/i;
  const legacy = /^(?:[A-Za-z]+, \d{2}-[A-Za-z]{3}-\d{2} \d{2}:\d{2}:\d{2} GMT|[A-Za-z]{3} [A-Za-z]{3} [ \d]\d \d{2}:\d{2}:\d{2} \d{4})$/i;
  if (httpDate.test(text) || legacy.test(text)) {
    const ms = Date.parse(text);
    if (Number.isFinite(ms)) return Math.max(1, Math.ceil((ms - now) / 1000));
  }
  return fallbackSeconds;
}

export function rateScope(base: string, url: string) {
  const path = url.split("?")[0].replace(/^\/+|\/+$/g, "");
  if (base === "/api/proxy") {
    try { partition = localStorage.getItem(prefix + "partition") || partition; } catch {}
    return "user:" + partition;
  }
  if (base === "/api/auth/") {
    if (["login","register","oauth","password/reset"].includes(path)) return path;
    if (["refresh","token/verify","password/reset/confirm","email/verify"].includes(path)) return "anonymous";
  }
  return "endpoint:" + path;
}

export function releaseAccount() {
  partition = "current";
  try { localStorage.removeItem(prefix + "partition"); } catch {}
}

export async function selectAccount(id: string) {
  if (!id || typeof window === "undefined" || !globalThis.crypto?.subtle) return;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ornder:quota:" + id)).catch(() => null);
  if (!digest) return;
  partition = Array.from(new Uint8Array(digest).slice(0,16), n => n.toString(16).padStart(2,"0")).join("");
  try { localStorage.setItem(prefix + "partition", partition); } catch {}
}

export function deadline(scope: string) {
  const key = prefix + scope;
  let until = memory.get(key) || 0;
  try { until = Math.max(until, Number(localStorage.getItem(key)) || 0); } catch {}
  if (until <= Date.now()) {
    memory.delete(key);
    return 0;
  }
  memory.set(key, until);
  return until;
}

export function defer(scope: string, seconds: number) {
  const until = Math.max(deadline(scope), Date.now() + seconds * 1000);
  memory.set(prefix + scope, until);
  try { localStorage.setItem(prefix + scope, String(until)); } catch {}
  return until;
}

export const rateMessage = "Too many requests. Please try again shortly.";
export const verificationInterval = 30000;
