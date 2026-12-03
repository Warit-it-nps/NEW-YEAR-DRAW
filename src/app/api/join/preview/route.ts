import { NextResponse } from "next/server";
import { createSupabaseAnonClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeRoomCode } from "@/lib/utils";
import type { EventPreview } from "@/types/database";

export async function GET(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const clientIp = forwardedFor?.split(",")[0]?.trim() || "unknown";
  const rate = checkRateLimit(`join-preview:${clientIp}`, 20, 60_000);

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่" },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const code = normalizeRoomCode(searchParams.get("code") ?? "");

  if (code.length !== 6) {
    return NextResponse.json(
      { error: "รหัสห้องต้องมี 6 หลัก" },
      { status: 400 }
    );
  }

  const supabase = createSupabaseAnonClient();
  const { data, error } = await supabase.rpc("preview_event_by_code", {
    p_room_code: code,
  });

  if (error) {
    return NextResponse.json(
      { error: "ไม่สามารถตรวจสอบรหัสห้องได้" },
      { status: 500 }
    );
  }

  const rows = (data ?? []) as EventPreview[];
  if (rows.length === 0) {
    return NextResponse.json(
      { error: "ไม่พบห้องจับสลากจากรหัสนี้" },
      { status: 404 }
    );
  }

  return NextResponse.json({ event: rows[0] });
}
