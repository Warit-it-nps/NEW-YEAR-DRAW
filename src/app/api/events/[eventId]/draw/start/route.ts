import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  // Calls transactional PostgreSQL RPC with FOR UPDATE row locks & Sattolo Derangement
  const { data, error } = await supabase.rpc("start_event_draw", {
    p_event_id: eventId,
  });

  if (error) {
    const status = error.message.includes("เฉพาะ Host") ? 403 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ result: data });
}
