import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DrawProgressRow } from "@/types/database";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Host & Event Staff Progress Endpoint:
 * Returns who has revealed vs pending WITHOUT ever leaking target assignments.
 */
export async function GET(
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

  const { data, error } = await supabase.rpc("get_event_draw_progress", {
    p_event_id: eventId,
  });

  if (error) {
    const status = error.message.includes("Permission denied") ? 403 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ progress: (data ?? []) as DrawProgressRow[] });
}
