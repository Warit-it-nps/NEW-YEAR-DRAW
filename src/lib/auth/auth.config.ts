import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Line from "next-auth/providers/line";
import type { GlobalRole } from "@/types/database";

/**
 * Edge-compatible Auth.js v5 configuration.
 * Imported by src/middleware.ts so the Vercel Edge Middleware stays lightweight
 * and never bundles server-only database clients.
 */
export const authConfig: NextAuthConfig = {
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      authorization: {
        params: {
          prompt: "select_account",
        },
      },
    }),
    Line({
      clientId: process.env.AUTH_LINE_ID,
      clientSecret: process.env.AUTH_LINE_SECRET,
      checks: ["state"],
      authorization: {
        params: {
          scope: "profile openid email",
        },
      },
    }),
  ],
  callbacks: {
    session({ session, token }) {
      if (session.user && typeof token.userId === "string") {
        session.user.id = token.userId;
        session.user.globalRole = (token.globalRole ?? "user") as GlobalRole;
        session.user.isBanned = Boolean(token.isBanned);
      }
      return session;
    },
  },
};
