import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";
import { mintSupabaseJwt } from "@/lib/auth/supabase-jwt";
import type { GlobalRole } from "@/types/database";

/**
 * Creates a per-request, user-scoped Supabase client backed by NEXT_PUBLIC_SUPABASE_ANON_KEY
 * and a freshly minted short-lived JWT carrying `sub = userId`.
 * All PostgreSQL queries and Storage operations run under strict Supabase RLS.
 */
export async function createSupabaseServerClient(
  userId: string,
  globalRole: GlobalRole = "user"
) {
  if (typeof window !== "undefined") {
    throw new Error("createSupabaseServerClient must only run on the server");
  }
  const accessToken = await mintSupabaseJwt(userId, globalRole);

  return createClient(serverEnv.supabaseUrl, serverEnv.supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Anonymous Supabase client (anon role).
 * Restricted by RLS to only explicitly granted public RPCs (e.g. preview_event_by_code).
 */
export function createSupabaseAnonClient() {
  return createClient(serverEnv.supabaseUrl, serverEnv.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
