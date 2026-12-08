import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only: redirects requests without a session cookie away from
 * protected areas. Real authorization happens in `requireRole` on the server.
 */
export function proxy(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);

  if (!sessionCookie) {
    return NextResponse.redirect(new URL("/logg-inn", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/radgiver/:path*", "/admin/:path*"],
};
