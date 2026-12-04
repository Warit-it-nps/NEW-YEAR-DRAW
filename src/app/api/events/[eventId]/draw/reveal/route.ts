import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DrawRevealResult } from "@/types/database";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Concurrency-Safe Reveal Endpoint:
 * Locks ONLY the caller's pre-computed derangement row with PostgreSQL `FOR UPDATE`,
 * stamps `revealed_at`, and returns their exclusive assignment with recipient display name.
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

  // Enforce draw experience mode & Host reveal gate
  const { data: eventRow } = await supabase
    .from("events")
    .select("theme_config, self_reveal_open")
    .eq("id", eventId)
    .maybeSingle();

  const drawModeUi =
    (eventRow?.theme_config as { drawModeUi?: string } | null)?.drawModeUi ??
    "live_stage";

  if (drawModeUi === "live_stage") {
    return NextResponse.json(
      {
        error:
          "ห้องนี้ใช้โหมดจับสลากทีละคนบนหน้าจอผู้จัดงาน กรุณารอลุ้นผลบนเวทีครับ",
      },
      { status: 403 }
    );
  }

  if (!eventRow?.self_reveal_open) {
    return NextResponse.json(
      {
        error: "รอผู้จัดงานกดเปิดชื่อก่อนจึงจะดูผลจับสลากได้",
      },
      { status: 403 }
    );
  }

  const { data, error } = await supabase.rpc("reveal_my_draw", {
    p_event_id: eventId,
  });

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "ไม่สามารถเปิดผลจับสลากได้" },
      { status: 400 }
    );
  }

  const result = data as DrawRevealResult;

  // Ensure recipient name & avatar are always populated (even in gift_number mode)
  // Allowed by RLS strictly because `revealed_at` was just stamped above.
  if (!result.target_display_name) {
    const { data: myMember } = await supabase
      .from("event_members")
      .select("id")
      .eq("event_id", eventId)
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (myMember?.id) {
      const { data: assignment } = await supabase
        .from("draw_assignments")
        .select("target_member_id")
        .eq("event_id", eventId)
        .eq("draw_round", result.draw_round)
        .eq("drawer_member_id", myMember.id)
        .maybeSingle();

      if (assignment?.target_member_id) {
        const { data: targetMember } = await supabase
          .from("event_members")
          .select("display_name, avatar_url, wish_note")
          .eq("id", assignment.target_member_id)
          .maybeSingle();

        if (targetMember) {
          result.target_display_name = targetMember.display_name;
          result.target_avatar_url = targetMember.avatar_url;
          result.target_wish_note = targetMember.wish_note;
        }
      }
    }
  }

  return NextResponse.json({ result });
}
