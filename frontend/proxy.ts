import { NextRequest, NextResponse } from "next/server";
import { accessName, authPost, privateHeaders } from "@/lib/server/session";

// A page request cannot see the /api/ refresh cookie. Leave session restoration
// to the gated layout and enforce permissions at Django on each API request.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const access = request.cookies.get(accessName)?.value;
  if (access && !request.nextUrl.searchParams.has("next") && (pathname === "/login" || pathname === "/signup")) {
    try {
      const result = await authPost("token/verify", { token: access });
      if (result.ok && result.headers.get("content-type")?.includes("application/json")) {
        const redirect = NextResponse.redirect(new URL("/home", request.url));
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
    "/home/:path*", "/profile/:path*", "/settings/:path*", "/notifications/:path*",
    "/moderator/:path*", "/communities/:path*", "/letters/:path*", "/saved/:path*",
    "/explore/:path*", "/create-post/:path*", "/my-posts/:path*", "/login", "/signup",
  ],
};
