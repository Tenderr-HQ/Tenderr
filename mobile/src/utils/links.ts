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
  "notifications",
  "settings",
]);

export function destination(input: string): string {
  if (input.length > 2048 || /[\\#\s]/.test(input)) return "/";
  const local = input
    .replace(/^ornder:\/\/\/?/, "/")
    .replace(/^exps?:\/\/[^/]+\/--\//, "/");
  if (/^\/post\/[a-f0-9-]{36}$/i.test(local)) return local;
  const match = /^\/([a-z-]+)\/?(?:\?token=([a-zA-Z0-9._~-]{1,1024}))?$/.exec(
    local,
  );
  if (!match?.[1] || !routes.has(match[1])) return "/";
  const [, route, token] = match;
  if (token && route !== "verify-email" && route !== "reset-password")
    return "/";
  return "/" + route + (token ? "?token=" + token : "");
}
