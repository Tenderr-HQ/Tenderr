import { createHash } from "node:crypto";
import { retrySeconds } from "../api/rate-limit";
import { djangoUrl, limited } from "./session";

// This cache can only deny a request. It never proves authentication.
const blocked = new Map<string, number>();
const pending = new Map<string, Promise<Response>>();
const keyFor = (access: string) => createHash("sha256").update(access).digest("hex");

export function userLimit(access: string) {
  const key = keyFor(access);
  const remaining = (blocked.get(key) ?? 0) - Date.now();
  if (remaining > 0) return limited(remaining / 1000);
  blocked.delete(key);
}

export function recordLimit(access: string, response: Response) {
  const key = keyFor(access);
  const until = Date.now() + retrySeconds(response.headers.get("Retry-After")) * 1000;
  if (blocked.size >= 4096) {
    for (const [id, expiry] of blocked) if (expiry <= Date.now()) blocked.delete(id);
  }
  if (blocked.size < 4096 || blocked.has(key)) blocked.set(key, Math.max(until, blocked.get(key) ?? 0));
}

// Batch callers before dispatch. Retain no successful decision after completion.
export async function viewerResponse(access: string) {
  const key = keyFor(access);
  let flight = pending.get(key);
  if (!flight) {
    flight = new Promise<void>(resolve => setTimeout(resolve, 25)).then(async () => {
      const cooldown = userLimit(access);
      if (cooldown) return cooldown;
      const result = await fetch(djangoUrl("accounts/me"), {
        headers: { Authorization: "Bearer " + access, Accept: "application/json" },
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
      });
      if (result.status === 429) recordLimit(access, result);
      return result;
    }).finally(() => pending.delete(key));
    pending.set(key, flight);
  }
  return (await flight).clone();
}
