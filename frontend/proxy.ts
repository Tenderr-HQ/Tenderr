
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE =
  process.env.JWT_ACCESS_COOKIE ||
  process.env.NEXT_PUBLIC_JWT_COOKIE ||
  "access_token";

const PROTECTED_ROUTES = [
  "/home",
  "/profile",
  "/settings",
  "/notifications",
  "/messages",
];

const AUTH_ROUTES = ["/login", "/signup"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const hasAccessToken = Boolean(
    request.cookies.get(ACCESS_COOKIE)?.value
  );

  const isProtectedRoute = PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  // Prevent unauthenticated users from accessing protected pages.
  if (isProtectedRoute && !hasAccessToken) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Prevent authenticated users from returning to login/signup.
  if (isAuthRoute && hasAccessToken) {
    return NextResponse.redirect(new URL("/home", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/home/:path*",
    "/profile/:path*",
    "/settings/:path*",
    "/notifications/:path*",
    "/messages/:path*",
    "/login",
    "/signup",
  ],
};
