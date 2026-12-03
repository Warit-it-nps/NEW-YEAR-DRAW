import { SignJWT } from "jose";
import { serverEnv } from "@/lib/env";
import type { GlobalRole } from "@/types/database";

/**
 * Mints a short-lived Supabase-compatible JWT signed with SUPABASE_JWT_SECRET.
 * Setting `sub = userId` and `role = "authenticated"` allows PostgreSQL's
 * `auth.uid()` and all Row Level Security (RLS) policies to work natively
 * with Auth.js v5 sessions.
 */
export async function mintSupabaseJwt(
  userId: string,
  globalRole: GlobalRole = "user"
): Promise<string> {
  const secret = new TextEncoder().encode(serverEnv.supabaseJwtSecret);

  return new SignJWT({
    role: "authenticated",
    app_role: globalRole,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(secret);
}
