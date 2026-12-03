import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth/auth.config";
import { sanitizeCallbackUrl } from "@/lib/utils";

const { auth } = NextAuth(authConfig);

const PROTECTED_PAGE_PREFIXES = ["/dashboard", "/events", "/admin"];
const PROTECTED_API_PREFIXES = ["/api/events", "/api/admin"];

function isPrefixMatch(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  return response;
}

export default auth((req) => {
  const { nextUrl } = req;
  const pathname = nextUrl.pathname;
  const session = req.auth;
  const isLoggedIn = Boolean(session?.user?.id);
  const isBanned = Boolean(session?.user?.isBanned);
  const isGlobalAdmin = session?.user?.globalRole === "global_admin";

  // 1. Protect private API routes with JSON errors (never redirect API calls to HTML)
  if (isPrefixMatch(pathname, PROTECTED_API_PREFIXES)) {
    if (!isLoggedIn) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      );
    }
    if (isBanned) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Account suspended" }, { status: 403 })
      );
    }
    if (
      (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) &&
      !isGlobalAdmin
    ) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Forbidden" }, { status: 403 })
      );
    }
    return applySecurityHeaders(NextResponse.next());
  }

  // 2. Protect private App Router pages
  if (isPrefixMatch(pathname, PROTECTED_PAGE_PREFIXES)) {
    if (!isLoggedIn) {
      const safePath = sanitizeCallbackUrl(`${pathname}${nextUrl.search}`);
      const loginUrl = new URL("/login", nextUrl.origin);
      loginUrl.searchParams.set("callbackUrl", safePath);
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }

    if (isBanned) {
      const bannedUrl = new URL("/login", nextUrl.origin);
      bannedUrl.searchParams.set("error", "AccountBanned");
      return applySecurityHeaders(NextResponse.redirect(bannedUrl));
    }

    // Strict Global Admin boundary
    if (
      (pathname === "/admin" || pathname.startsWith("/admin/")) &&
      !isGlobalAdmin
    ) {
      const forbiddenUrl = new URL("/dashboard", nextUrl.origin);
      forbiddenUrl.searchParams.set("error", "Forbidden");
      return applySecurityHeaders(NextResponse.redirect(forbiddenUrl));
    }

    return applySecurityHeaders(NextResponse.next());
  }

  // 3. Redirect already-signed-in active users away from /login
  if (pathname === "/login" && isLoggedIn && !isBanned) {
    const safeRedirect = sanitizeCallbackUrl(
      nextUrl.searchParams.get("callbackUrl"),
      "/dashboard"
    );
    return applySecurityHeaders(
      NextResponse.redirect(new URL(safeRedirect, nextUrl.origin))
    );
  }

  return applySecurityHeaders(NextResponse.next());
});

export const config = {
  matcher: [
    /*
     * Run on all paths except static files and Next.js internals.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
