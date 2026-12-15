import { NextRequest, NextResponse } from "next/server";
import { viewerResponse } from "./lib/server/viewer";
import { accessName, objectBody, privateHeaders } from "@/lib/server/session";

// A page request cannot see the /api/ refresh cookie. Leave session restoration
// to the gated layout and enforce permissions at Django on each API request.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const access = request.cookies.get(accessName)?.value;
  if (access && !request.headers.has("next-router-prefetch") && !request.nextUrl.searchParams.has("next") && (pathname === "/login" || pathname === "/signup")) {
    try {
      const result = await viewerResponse(access);
      if (result.ok && result.headers.get("content-type")?.includes("application/json")) {
        const me = await objectBody(result);
        if (!me.id || typeof me.is_email_verified !== "boolean") return NextResponse.next();
        const redirect = NextResponse.redirect(new URL(me.is_email_verified ? "/home" : "/verify-email", request.url));
        redirect.headers.set("Cache-Control", privateHeaders["Cache-Control"]);
        return redirect;
      }
    } catch { /* Keep login available during an upstream outage. */ }
  }
  const response = NextResponse.next();
  response.headers.set("Cache-Control", privateHeaders["Cache-Control"]);
  return response;
}

export const config = {
  matcher: [
    "/user/:path*", "/post/:path*", "/category/:path*", "/feed/:path*",
    "/home/:path*", "/profile/:path*", "/settings/:path*", "/notifications/:path*",
    "/moderator/:path*", "/communities/:path*", "/letters/:path*", "/saved/:path*",
    "/explore/:path*", "/create-post/:path*", "/my-posts/:path*", "/login", "/signup",
  ],
};
