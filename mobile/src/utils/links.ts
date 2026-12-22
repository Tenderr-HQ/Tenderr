import { isUUID } from "../api/ids";
// Only routing is allowed here. A link never authenticates a user or submits a token.
const routes = new Set([
  "login",
  "signup",
  "forgot-password",
  "reset-password",
  "verify-email",
  "home",
  "explore",
  "create-post",
  "saved",
  "communities",
  "profile",
  "letters",
  "my-posts",
  "notifications",
  "settings",
]);

export function destination(input: string): string {
  if (input.length > 2048 || /[\\#\s]/.test(input)) return "/";
  const local = input
    .replace(/^ornder:\/\/\/?/, "/")
    .replace(/^exps?:\/\/[^/]+\/--\//, "/");
  const content = /^\/(posts?|letters)\/([a-f0-9-]+)\/?$/i.exec(local);
  if (content && isUUID(content[2]))
    return content[1] === "letters"
      ? "/letters?letter=" + content[2]
      : "/post/" + content[2];
  const profile = /^\/(?:user|profile)\/([a-zA-Z0-9_]{3,30})\/?$/.exec(local);
  if (profile) return "/user/" + profile[1];
  if (local === "/feed" || local === "/feed/") return "/home";
  if (/^\/letters\?letter=/.test(local) && isUUID(local.slice(16)))
    return local;
  const match = /^\/([a-z-]+)\/?(?:\?token=([a-zA-Z0-9._~-]{1,1024}))?$/.exec(
    local,
  );
  if (!match?.[1] || !routes.has(match[1])) return "/";
  const [, route, token] = match;
  if (token && route !== "verify-email" && route !== "reset-password")
    return "/";
  return "/" + route + (token ? "?token=" + token : "");
}

// Supply a platform-verified HTTPS origin only after domain association is deployed.
export function verifiedDestination(input: string, origin: string) {
  if (input.length > 2048 || /[\\#\s]/.test(input)) return "/";
  try {
    const url = new URL(input);
    if (
      url.protocol !== "https:" ||
      url.origin !== origin ||
      url.username ||
      url.password ||
      url.hash
    )
      return "/";
    return destination(url.pathname + url.search);
  } catch {
    return "/";
  }
}
