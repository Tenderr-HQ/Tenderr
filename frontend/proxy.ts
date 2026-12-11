
import { NextRequest, NextResponse } from "next/server";

// ---------- Configuration ----------

const ACCESS_COOKIE =
  process.env.JWT_ACCESS_COOKIE || "unheard_access";

const PROTECTED_ROUTES = [
  "/feed",
  "/home",
  "/profile",
  "/settings",
  "/notifications",
  "/messages",
  "/moderator",
];

const AUTH_ROUTES = ["/login", "/signup"];

// ---------- Route Protection ----------

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const hasAccessToken = Boolean(
    request.cookies.get(ACCESS_COOKIE)?.value
  );

  const isProtectedRoute = PROTECTED_ROUTES.some(
    (route) =>
      pathname === route || pathname.startsWith(`${route}/`)
  );

  const isAuthRoute = AUTH_ROUTES.some(
    (route) =>
      pathname === route || pathname.startsWith(`${route}/`)
  );

  // Redirect unauthenticated users to login.
  if (isProtectedRoute && !hasAccessToken) {
    const loginUrl = new URL("/login", request.url);
    if (pathname === "/moderator" || pathname.startsWith("/moderator/")) {
      loginUrl.searchParams.set("next", "/moderator/queue");
    }
    return NextResponse.redirect(
      loginUrl
    );
  }

  // Redirect authenticated users away from login/signup.
  if (isAuthRoute && hasAccessToken) {
    return NextResponse.redirect(
      new URL("/home", request.url)
    );
  }

  return NextResponse.next();
}

// ---------- Middleware Matcher ----------

export const config = {
  matcher: [
    "/home/:path*",
    "/profile/:path*",
    "/settings/:path*",
    "/notifications/:path*",
    "/messages/:path*",
    "/moderator/:path*",
    "/login",
    "/signup",
  ],
};
