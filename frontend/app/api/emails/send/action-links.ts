const absoluteUrl = /^(https?:\/\/(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::\d+)?)(\/[^?#]*)?(?=[?#]|$)/i;

function parseUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048 || /[\s\\]/.test(value)) return null;
  if (Array.from(value).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return null;

  const match = absoluteUrl.exec(value);
  if (!match) return null;

  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    const localHttpAllowed = process.env.NODE_ENV !== "production" && url.protocol === "http:" && loopback;
    if ((url.protocol !== "https:" && !localHttpAllowed) || url.username || url.password) return null;
    if (loopback && process.env.NODE_ENV === "production") return null;

    const path = match[2] || "/";
    const decodedPath = decodeURIComponent(path);
    if (
      decodedPath.startsWith("//") ||
      /https?:\/|:\/\/|\\/i.test(decodedPath) ||
      decodedPath.split("/").some((part) => part === "." || part === "..")
    ) return null;

    return { url, path, suffix: value.slice(match[0].length) };
  } catch {
    return null;
  }
}

export function getTrustedOrigin(value: unknown): string | undefined {
  const parsed = parseUrl(value);
  return parsed?.path === "/" && parsed.suffix === "" ? parsed.url.origin : undefined;
}

export function readUrl(value: unknown, origin: string, paths?: readonly string[]): string | null {
  const parsed = parseUrl(value);
  if (!parsed || parsed.url.origin !== origin) return null;
  if (paths && (!paths.includes(parsed.path.replace(/\/$/, "")) || parsed.suffix)) return null;
  return parsed.url.href;
}

export function readTokenUrl(
  value: unknown,
  origin: string,
  path: "/verify-email" | "/reset-password",
): string | null {
  const parsed = parseUrl(value);
  if (!parsed || parsed.url.origin !== origin || parsed.path.replace(/\/$/, "") !== path) return null;
  return /^\?token=[A-Za-z0-9_-]+$/.test(parsed.suffix) ? parsed.url.href : null;
}
