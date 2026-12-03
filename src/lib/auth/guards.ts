import { redirect } from "next/navigation";
import { auth } from "./auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DbEvent, DbEventMember, EventRole, GlobalRole } from "@/types/database";

export interface AuthenticatedContext {
  user: {
    id: string;
    name: string | null;
    email: string | null;
    image: string | null;
    globalRole: GlobalRole;
  };
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
}

/**
 * Ensures the request has a valid, non-banned authenticated session and returns
 * a user-scoped Supabase client with RLS enforced via freshly minted JWT.
 */
export async function requireAuth(callbackPath?: string): Promise<AuthenticatedContext> {
  const session = await auth();

  if (!session?.user?.id) {
    const target = callbackPath
      ? `/login?callbackUrl=${encodeURIComponent(callbackPath)}`
      : "/login";
    redirect(target);
  }

  if (session.user.isBanned) {
    redirect("/login?error=AccountBanned");
  }

  const supabase = await createSupabaseServerClient(
    session.user.id,
    session.user.globalRole
  );

  // Live check against DB so newly banned users are blocked immediately
  const { data: liveUser } = await supabase
    .from("users")
    .select("global_role, is_banned")
    .eq("id", session.user.id)
    .maybeSingle();

  if (liveUser?.is_banned) {
    redirect("/login?error=AccountBanned");
  }

  const effectiveRole: GlobalRole =
    (liveUser?.global_role as GlobalRole | undefined) ?? session.user.globalRole;

  return {
    user: {
      id: session.user.id,
      name: session.user.name ?? null,
      email: session.user.email ?? null,
      image: session.user.image ?? null,
      globalRole: effectiveRole,
    },
    supabase,
  };
}

/**
 * Strict Global Admin guard for Server Components.
 * Verifies role both in session token AND live in PostgreSQL via RLS.
 */
export async function requireGlobalAdmin(): Promise<AuthenticatedContext> {
  const ctx = await requireAuth("/admin");
  if (ctx.user.globalRole !== "global_admin") {
    redirect("/dashboard?error=Forbidden");
  }

  // Live DB check so demoted/banned admins lose access immediately
  const { data: liveUser } = await ctx.supabase
    .from("users")
    .select("global_role, is_banned")
    .eq("id", ctx.user.id)
    .single();

  if (!liveUser || liveUser.is_banned || liveUser.global_role !== "global_admin") {
    redirect("/dashboard?error=Forbidden");
  }

  return ctx;
}

/**
 * Verifies the user belongs to the target event (strict Room A/B isolation via RLS)
 * and optionally enforces specific per-event roles (e.g. ['host'], ['host', 'staff']).
 */
export async function requireEventAccess(
  eventId: string,
  allowedRoles?: EventRole[]
): Promise<AuthenticatedContext & { event: DbEvent; membership: DbEventMember }> {
  const ctx = await requireAuth(`/events/${eventId}`);

  // RLS automatically denies any event the user is not a member of
  const { data: event, error: eventError } = await ctx.supabase
    .from("events")
    .select("*")
    .eq("id", eventId)
    .maybeSingle();

  if (eventError || !event) {
    redirect("/dashboard?error=RoomNotFound");
  }

  const { data: membership, error: memberError } = await ctx.supabase
    .from("event_members")
    .select("*")
    .eq("event_id", eventId)
    .eq("user_id", ctx.user.id)
    .maybeSingle();

  if (memberError || !membership) {
    redirect("/dashboard?error=RoomNotFound");
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const hasRole =
      membership.status === "approved" && allowedRoles.includes(membership.role);
    if (!hasRole) {
      redirect(`/events/${eventId}?error=Forbidden`);
    }
  }

  return {
    ...ctx,
    event: event as DbEvent,
    membership: membership as DbEventMember,
  };
}
