import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DrawRevealResult } from "@/types/database";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Concurrency-Safe Reveal Endpoint:
 * Locks ONLY the caller's pre-computed derangement row with PostgreSQL `FOR UPDATE`,
 * stamps `revealed_at`, and returns their exclusive assignment.
 * Idempotent: repeated clicks return the exact same assignment safely.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id || session.user.isBanned) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { eventId } = await context.params;
  if (!UUID_RE.test(eventId)) {
    return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient(
    session.user.id,
    session.user.globalRole
  );

  const { data, error } = await supabase.rpc("reveal_my_draw", {
    p_event_id: eventId,
  });

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "ไม่สามารถเปิดผลจับสลากได้" },
      { status: 400 }
    );
  }

  return NextResponse.json({ result: data as DrawRevealResult });
}
