import NextAuth from "next-auth";
import { authConfig } from "./auth.config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";
import type { DbUser, GlobalRole } from "@/types/database";

interface SyncOAuthInput {
  provider: "google" | "line";
  providerAccountId: string;
  email: string | null;
  name: string | null;
  image: string | null;
}

function resolveDisplayName(name: string | null, email: string | null): string {
  const trimmed = name?.trim();
  if (trimmed && trimmed.length > 0) return trimmed.slice(0, 80);
  if (email) return email.split("@")[0].slice(0, 80);
  return "ผู้ร่วมงาน";
}

function shouldBeGlobalAdmin(email: string | null): boolean {
  if (!email) return false;
  return serverEnv.globalAdminEmails.includes(email.trim().toLowerCase());
}

/**
 * Synchronizes an authenticated Google or LINE identity with `public.users`
 * and `public.user_accounts`. Handles LINE users who do not share an email.
 */
async function syncOAuthUser(input: SyncOAuthInput): Promise<DbUser> {
  const supabase = createSupabaseAdminClient();
  const normalizedEmail = input.email?.trim().toLowerCase() || null;
  const displayName = resolveDisplayName(input.name, normalizedEmail);

  // 1. Check existing OAuth account link
  const { data: existingLink, error: linkError } = await supabase
    .from("user_accounts")
    .select("user_id")
    .eq("provider", input.provider)
    .eq("provider_account_id", input.providerAccountId)
    .maybeSingle();

  if (linkError) {
    throw new Error(`Failed to lookup user account: ${linkError.message}`);
  }

  let dbUser: DbUser | null = null;

  if (existingLink?.user_id) {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("id", existingLink.user_id)
      .single();

    if (error || !data) {
      throw new Error(`Linked user record not found: ${error?.message}`);
    }
    dbUser = data as DbUser;

    // Refresh avatar / bootstrap global admin if needed
    const updates: Partial<DbUser> = {};
    if (input.image && input.image !== dbUser.avatar_url) {
      updates.avatar_url = input.image;
    }
    if (!dbUser.email && normalizedEmail) {
      updates.email = normalizedEmail;
    }
    if (dbUser.global_role !== "global_admin" && shouldBeGlobalAdmin(normalizedEmail ?? dbUser.email)) {
      updates.global_role = "global_admin";
    }

    if (Object.keys(updates).length > 0) {
      const { data: updated } = await supabase
        .from("users")
        .update(updates)
        .eq("id", dbUser.id)
        .select("*")
        .single();
      if (updated) dbUser = updated as DbUser;
    }

    return dbUser;
  }

  // 2. If email exists, link to an existing user with the same email
  if (normalizedEmail) {
    const { data: existingByEmail } = await supabase
      .from("users")
      .select("*")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (existingByEmail) {
      dbUser = existingByEmail as DbUser;
    }
  }

  // 3. Create new user if none found
  if (!dbUser) {
    const initialRole: GlobalRole = shouldBeGlobalAdmin(normalizedEmail)
      ? "global_admin"
      : "user";

    const { data: createdUser, error: createError } = await supabase
      .from("users")
      .insert({
        email: normalizedEmail,
        display_name: displayName,
        avatar_url: input.image,
        global_role: initialRole,
      })
      .select("*")
      .single();

    if (createError || !createdUser) {
      throw new Error(`Failed to create user: ${createError?.message}`);
    }
    dbUser = createdUser as DbUser;
  }

  // 4. Create provider link row (idempotent upsert on provider + provider_account_id)
  const { error: upsertLinkError } = await supabase
    .from("user_accounts")
    .upsert(
      {
        user_id: dbUser.id,
        provider: input.provider,
        provider_account_id: input.providerAccountId,
      },
      { onConflict: "provider,provider_account_id" }
    );

  if (upsertLinkError) {
    throw new Error(`Failed to link OAuth account: ${upsertLinkError.message}`);
  }

  return dbUser;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }) {
      if (!account || (account.provider !== "google" && account.provider !== "line")) {
        return false;
      }

      try {
        const dbUser = await syncOAuthUser({
          provider: account.provider,
          providerAccountId: account.providerAccountId,
          email: user.email ?? null,
          name: user.name ?? null,
          image: user.image ?? null,
        });

        if (dbUser.is_banned) {
          return "/login?error=AccountBanned";
        }

        // Attach resolved UUID & role for immediate pickup in jwt callback
        user.id = dbUser.id;
        user.globalRole = dbUser.global_role;
        user.isBanned = dbUser.is_banned;
        return true;
      } catch (error) {
        console.error("[auth] OAuth user sync failed:", error);
        return "/login?error=OAuthSyncFailed";
      }
    },
    async jwt({ token, user, account }) {
      // Runs on initial sign-in
      if (account && (account.provider === "google" || account.provider === "line")) {
        if (user?.id && user?.globalRole) {
          token.userId = user.id;
          token.globalRole = user.globalRole;
          token.isBanned = Boolean(user.isBanned);
        } else {
          // Defensive fallback if user mutations were not forwarded
          const dbUser = await syncOAuthUser({
            provider: account.provider,
            providerAccountId: account.providerAccountId,
            email: user?.email ?? token.email ?? null,
            name: user?.name ?? token.name ?? null,
            image: user?.image ?? token.picture ?? null,
          });
          token.userId = dbUser.id;
          token.globalRole = dbUser.global_role;
          token.isBanned = dbUser.is_banned;
        }
      }
      return token;
    },
  },
});
