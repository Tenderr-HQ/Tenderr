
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
    return NextResponse.redirect(
      new URL("/login", request.url)
    );
  }

  // Redirect authenticated users away from login/signup.
  if (isAuthRoute && hasAccessToken) {
    return NextResponse.redirect(
      new URL("/feed", request.url)
    );
  }

  return NextResponse.next();
}

// ---------- Middleware Matcher ----------

export const config = {
  matcher: [
    "/feed/:path*",
    "/home/:path*",
    "/profile/:path*",
    "/settings/:path*",
    "/notifications/:path*",
    "/messages/:path*",
    "/login",
    "/signup",
  ],
};