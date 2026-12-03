import Link from "next/link";
import { AlertTriangle, Clock, Gift, PartyPopper } from "lucide-react";
import { requireEventAccess } from "@/lib/auth/guards";
import { normalizeThemeConfig } from "@/lib/theme";
import { EventThemeShell } from "@/components/events/event-theme-shell";
import { EventSubnav } from "@/components/events/event-subnav";
import { DrawRevealStage } from "@/components/events/draw-reveal-stage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DrawRevealResult } from "@/types/database";

export default async function EventDrawPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const { event, membership, supabase } = await requireEventAccess(eventId);
  const theme = normalizeThemeConfig(event.theme_config);

  // If the user already revealed in this round, RLS allows reading ONLY their revealed row.
  // Before revealing, RLS strictly returns 0 rows so the target is NEVER sent in SSR HTML!
  let initialRevealedResult: DrawRevealResult | null = null;

  if (
    !event.is_suspended &&
    event.status !== "open" &&
    event.current_round > 0 &&
    membership.status === "approved" &&
    membership.participation_type === "exchange"
  ) {
    const { data: revealedRow } = await supabase
      .from("draw_assignments")
      .select("draw_round, revealed_at, assigned_gift_number, target_member_id")
      .eq("event_id", eventId)
      .eq("draw_round", event.current_round)
      .eq("drawer_member_id", membership.id)
      .not("revealed_at", "is", null)
      .maybeSingle();

    if (revealedRow && revealedRow.revealed_at) {
      const { data: targetMember } = await supabase
        .from("event_members")
        .select("display_name, avatar_url, wish_note")
        .eq("id", revealedRow.target_member_id)
        .maybeSingle();

      if (event.draw_mode === "secret_santa") {
        initialRevealedResult = {
          draw_mode: "secret_santa",
          draw_round: revealedRow.draw_round,
          revealed_at: revealedRow.revealed_at,
          target_display_name: targetMember?.display_name ?? "เพื่อนร่วมห้อง",
          target_avatar_url: targetMember?.avatar_url ?? null,
          target_wish_note: targetMember?.wish_note ?? null,
          assigned_gift_number: null,
        };
      } else {
        initialRevealedResult = {
          draw_mode: "gift_number",
          draw_round: revealedRow.draw_round,
          revealed_at: revealedRow.revealed_at,
          assigned_gift_number: revealedRow.assigned_gift_number,
          my_brought_gift_number: membership.brought_gift_number,
          target_display_name: event.reveal_giver_on_gift_number
            ? targetMember?.display_name ?? null
            : null,
          target_avatar_url: event.reveal_giver_on_gift_number
            ? targetMember?.avatar_url ?? null
            : null,
        };
      }
    }
  }

  return (
    <EventThemeShell theme={theme}>
      <div className="mx-auto max-w-xl space-y-6 px-4 py-6 sm:py-10">
        <EventSubnav
          eventId={event.id}
          role={membership.role}
          status={event.status}
          participationType={membership.participation_type}
        />

        {event.is_suspended ? (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="flex items-start gap-3 p-6 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">ห้องนี้ถูกระงับการใช้งาน</p>
                <p className="mt-1">ไม่สามารถจับสลากหรือดูผลได้ในขณะนี้</p>
              </div>
            </CardContent>
          </Card>
        ) : membership.status !== "approved" ? (
          <Card className="border-amber-200 bg-amber-50">
            <CardContent className="flex items-start gap-3 p-6 text-sm text-amber-900">
              <Clock className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">คำขอเข้าร่วมของคุณยังรอการอนุมัติ</p>
                <p className="mt-1">กรุณารอ Host หรือ Event Staff อนุมัติก่อนครับ</p>
              </div>
            </CardContent>
          </Card>
        ) : membership.participation_type === "attend_only" ? (
          <Card>
            <CardContent className="flex flex-col items-center py-10 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-100 text-purple-600">
                <PartyPopper className="h-7 w-7" />
              </div>
              <h1 className="text-lg font-bold text-gray-900">
                คุณเข้าร่วมงานอย่างเดียว (ไม่ร่วมจับของขวัญ)
              </h1>
              <p className="mt-1.5 max-w-sm text-sm text-gray-600">
                สถานะของคุณไม่ได้รวมอยู่ในวงจับสลากของห้องนี้ สามารถกลับไปดูกติกาและร่วมสนุกที่หน้าห้องหลักได้เลยครับ
              </p>
              <Button variant="outline" asChild className="mt-5">
                <Link href={`/events/${event.id}`}>← กลับหน้าห้อง</Link>
              </Button>
            </CardContent>
          </Card>
        ) : event.status === "open" ? (
          <Card>
            <CardContent className="flex flex-col items-center py-10 text-center">
              <div
                className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl text-white"
                style={{ backgroundColor: theme.primary }}
              >
                <Gift className="h-7 w-7" />
              </div>
              <h1 className="text-lg font-bold text-gray-900">
                รอผู้จัดงาน (Host) กดเริ่มการจับสลาก
              </h1>
              <p className="mt-1.5 max-w-sm text-sm text-gray-600">
                เมื่อ Host เริ่มการจับสลากแล้ว คุณสามารถกลับมาที่หน้านี้เพื่อกดลุ้นผลได้เลยทันที
              </p>
              <Button variant="outline" asChild className="mt-5">
                <Link href={`/events/${event.id}`}>← กลับหน้าห้อง</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <DrawRevealStage
            eventId={event.id}
            eventTitle={event.title}
            drawMode={event.draw_mode}
            drawRound={event.current_round}
            budgetText={event.budget_text}
            myDisplayName={membership.display_name}
            myBroughtGiftNumber={membership.brought_gift_number}
            theme={theme}
            initialRevealedResult={initialRevealedResult}
          />
        )}
      </div>
    </EventThemeShell>
  );
}
