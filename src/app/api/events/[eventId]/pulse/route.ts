import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lightweight RLS-enforced pulse endpoint for Free-Tier Realtime UI sync.
 * Returns a compact fingerprint string; clients call `router.refresh()` ONLY
 * when the fingerprint changes (new joins, approvals, check-ins, draw started, reveals).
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

  const [eventRes, membersRes] = await Promise.all([
    supabase
      .from("events")
      .select(
        "status, current_round, is_locked, self_reveal_open, is_suspended, room_code, updated_at"
      )
      .eq("id", eventId)
      .maybeSingle(),
    supabase
      .from("event_members")
      .select("id, role, status, participation_type, gift_brought, gift_received, updated_at")
      .eq("event_id", eventId),
  ]);

  if (eventRes.error || !eventRes.data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const members = membersRes.data ?? [];
  const latestMemberUpdate = members.reduce(
    (max, m) => (m.updated_at && m.updated_at > max ? m.updated_at : max),
    ""
  );

  const approvedCount = members.filter((m) => m.status === "approved").length;
  const pendingCount = members.filter((m) => m.status === "pending").length;
  const exchangeCount = members.filter(
    (m) => m.status === "approved" && m.participation_type === "exchange"
  ).length;
  const giftBroughtCount = members.filter((m) => m.gift_brought).length;
  const giftReceivedCount = members.filter((m) => m.gift_received).length;

  // Include draw reveal count & latest timestamp so BOTH Host/Staff and Watch-Party participants sync live
  let revealedCount = 0;
  let latestRevealAt = "";
  if (eventRes.data.status !== "open") {
    const { data: stageFeed } = await supabase.rpc("get_stage_draw_feed", {
      p_event_id: eventId,
    });
    if (Array.isArray(stageFeed) && stageFeed.length > 0) {
      revealedCount = stageFeed.length;
      latestRevealAt = String(stageFeed[0]?.revealed_at ?? "");
    } else {
      const { data: progress } = await supabase.rpc("get_event_draw_progress", {
        p_event_id: eventId,
      });
      if (Array.isArray(progress)) {
        revealedCount = progress.filter((row) => row.has_revealed).length;
      }
    }
  }

  const ev = eventRes.data;
  const signature = [
    ev.status,
    ev.current_round,
    ev.is_locked ? 1 : 0,
    ev.self_reveal_open ? 1 : 0,
    ev.is_suspended ? 1 : 0,
    ev.room_code,
    ev.updated_at,
    members.length,
    approvedCount,
    pendingCount,
    exchangeCount,
    giftBroughtCount,
    giftReceivedCount,
    revealedCount,
    latestRevealAt,
    latestMemberUpdate,
  ].join("|");

  return NextResponse.json(
    { signature },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
