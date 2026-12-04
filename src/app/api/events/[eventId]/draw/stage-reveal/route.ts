import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { StageRevealResponse } from "@/types/database";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const bodySchema = z
  .object({
    drawerMemberId: z.string().uuid().optional().nullable(),
  })
  .optional();

/**
 * Host / Staff Live Stage Endpoint:
 * Reveals ONE participant's draw at a time on the shared party screen.
 * If `drawerMemberId` is omitted, PostgreSQL randomly selects the next unrevealed person.
 */
export async function POST(
  request: Request,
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

  let drawerMemberId: string | null = null;
  try {
    const raw = await request.text();
    if (raw.trim().length > 0) {
      const parsed = bodySchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
      }
      drawerMemberId = parsed.data?.drawerMemberId ?? null;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient(
    session.user.id,
    session.user.globalRole
  );

  const { data, error } = await supabase.rpc("host_reveal_member_draw", {
    p_event_id: eventId,
    p_drawer_member_id: drawerMemberId,
  });

  if (error || !data) {
    const status =
      error?.message.includes("เฉพาะ Host") ||
      error?.message.includes("โหมดต่างคนต่างกด")
        ? 403
        : 400;
    return NextResponse.json(
      { error: error?.message ?? "ไม่สามารถเปิดผลบนเวทีได้" },
      { status }
    );
  }

  return NextResponse.json({ result: data as StageRevealResponse });
}
