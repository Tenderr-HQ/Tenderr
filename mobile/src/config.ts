export function apiRoot(input?: string) {
  if (!input) return undefined;
  try {
    const url = new URL(input);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !url.pathname.replace(/\/$/, "").endsWith("/api")
    )
      return undefined;
    return url.href.replace(/\/?$/, "/");
  } catch {
    return undefined;
  }
}
export const baseURL = apiRoot(process.env.EXPO_PUBLIC_API_URL);
