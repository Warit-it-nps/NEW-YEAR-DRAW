import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";

/**
 * Service-role Supabase client that bypasses RLS.
 * STRICT POLICY: Use ONLY inside Auth.js OAuth sign-in sync (public.users / public.user_accounts).
 * Never use this client for tenant/room queries — use createSupabaseServerClient() instead.
 */
export function createSupabaseAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createSupabaseAdminClient must only run on the server");
  }
  return createClient(serverEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
