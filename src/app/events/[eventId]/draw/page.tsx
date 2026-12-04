import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Gift,
  Hash,
  Lock,
  PartyPopper,
  Sparkles,
  Tv,
} from "lucide-react";
import { requireEventAccess } from "@/lib/auth/guards";
import { normalizeThemeConfig } from "@/lib/theme";
import { EventThemeShell } from "@/components/events/event-theme-shell";
import { EventSubnav } from "@/components/events/event-subnav";
import { EventLiveSync } from "@/components/events/event-live-sync";
import { DrawRevealStage } from "@/components/events/draw-reveal-stage";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DrawRevealResult, StageRevealItem } from "@/types/database";

export default async function EventDrawPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const { event, membership, supabase } = await requireEventAccess(eventId);
  const theme = normalizeThemeConfig(event.theme_config);
  const isLiveStageMode = theme.drawModeUi !== "self_draw";
  const isManager = membership.role === "host" || membership.role === "staff";

  // Candidate names (other exchange participants in this room) for the rolling name animation
  let candidateNames: string[] = [];
  let totalExchangeCount = 0;
  if (membership.status === "approved") {
    const { data: poolMembers } = await supabase
      .from("event_members")
      .select("id, display_name")
      .eq("event_id", eventId)
      .eq("status", "approved")
      .eq("participation_type", "exchange");

    const list = poolMembers ?? [];
    totalExchangeCount = list.length;
    candidateNames = list
      .filter((m) => m.id !== membership.id)
      .map((m) => m.display_name as string);
  }

  // Live Stage Feed (when live_stage mode is active & draw has started)
  let stageFeed: StageRevealItem[] = [];
  if (
    isLiveStageMode &&
    !event.is_suspended &&
    event.status !== "open" &&
    event.current_round > 0 &&
    membership.status === "approved"
  ) {
    const { data: feedRaw } = await supabase.rpc("get_stage_draw_feed", {
      p_event_id: eventId,
    });
    stageFeed = (feedRaw ?? []) as StageRevealItem[];
  }

  const myStageResult =
    stageFeed.find((item) => item.drawer_member_id === membership.id) ?? null;
  const latestStageReveal = stageFeed[0] ?? null;
  const isMyTurnNext =
    !myStageResult &&
    Boolean(latestStageReveal && latestStageReveal.target_member_id === membership.id);

  // Individual Self-Draw result (only used when Host chose self_draw mode)
  let initialRevealedResult: DrawRevealResult | null = null;
  if (
    !isLiveStageMode &&
    !event.is_suspended &&
    event.status !== "open" &&
    event.self_reveal_open &&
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

      initialRevealedResult = {
        draw_mode: event.draw_mode,
        draw_round: revealedRow.draw_round,
        revealed_at: revealedRow.revealed_at,
        target_display_name: targetMember?.display_name ?? "เพื่อนร่วมห้อง",
        target_avatar_url: targetMember?.avatar_url ?? null,
        target_wish_note: targetMember?.wish_note ?? null,
        assigned_gift_number: revealedRow.assigned_gift_number,
        my_brought_gift_number: membership.brought_gift_number,
      };
    }
  }

  return (
    <EventThemeShell theme={theme}>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:py-10">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <EventSubnav
            eventId={event.id}
            role={membership.role}
            status={event.status}
            participationType={membership.participation_type}
            drawModeUi={theme.drawModeUi}
          />
          <EventLiveSync eventId={event.id} intervalMs={2500} />
        </div>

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
                <p className="mt-1">
                  กรุณารอ Host หรือ Event Staff อนุมัติก่อนครับ (หน้าจอจะอัปเดตอัตโนมัติ)
                </p>
              </div>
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
                รอผู้จัดงาน (Host) เปิดเวทีจับสลาก
              </h1>
              <p className="mt-1.5 max-w-sm text-sm text-gray-600">
                หน้านี้จะอัปเดตอัตโนมัติทันทีที่ผู้จัดงานกดเริ่มจับสลากครับ
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {isManager && (
                  <Button asChild>
                    <Link href={`/events/${event.id}/stage`}>
                      <Tv className="h-4 w-4" />
                      ไปหน้าจอเวทีจับสลาก (Live Stage)
                    </Link>
                  </Button>
                )}
                <Button variant="outline" asChild>
                  <Link href={`/events/${event.id}`}>← กลับหน้าห้อง</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : isLiveStageMode ? (
          /* LIVE WATCH PARTY MODE (Synced 1-by-1 from Host's Big Screen!) */
          <div className="space-y-5">
            {isManager && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-white/95 p-3.5 shadow-xs">
                <p className="text-sm font-semibold text-gray-800">ควบคุมการจับสลาก</p>
                <Button size="sm" asChild>
                  <Link href={`/events/${event.id}/stage`}>
                    <Tv className="h-4 w-4" />
                    เปิดเวทีจับสลาก
                  </Link>
                </Button>
              </div>
            )}

            {/* Latest Revealed Pair Banner */}
            <Card className="overflow-hidden border-0 shadow-xl">
              <div
                className="px-6 py-8 text-center text-white"
                style={{
                  background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
                }}
              >
                <Badge className="mb-3 bg-white/20 px-3 py-1 text-white backdrop-blur-xs">
                  <Sparkles className="h-3 w-3" />
                  {stageFeed.length} / {totalExchangeCount} คน
                </Badge>

                {latestStageReveal ? (
                  <div className="space-y-4">
                    <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
                      🎉 ผลล่าสุดที่เพิ่งเปิดบนเวที
                    </p>
                    <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
                      <div className="flex items-center gap-2 rounded-2xl bg-white/20 px-4 py-2.5 backdrop-blur-xs">
                        <Avatar className="h-9 w-9 border border-white/70">
                          <AvatarImage
                            src={latestStageReveal.drawer_avatar_url ?? undefined}
                            alt={latestStageReveal.drawer_display_name}
                          />
                          <AvatarFallback>
                            {latestStageReveal.drawer_display_name.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-lg font-extrabold">
                          {latestStageReveal.drawer_display_name}
                        </span>
                      </div>

                      <ArrowRight className="h-5 w-5 shrink-0 rotate-90 sm:rotate-0" />

                      <div className="flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-gray-900 shadow-lg">
                        <Avatar className="h-9 w-9">
                          <AvatarImage
                            src={latestStageReveal.target_avatar_url ?? undefined}
                            alt={latestStageReveal.target_display_name}
                          />
                          <AvatarFallback>
                            {latestStageReveal.target_display_name.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span
                          className="text-xl font-black"
                          style={{ color: theme.primary }}
                        >
                          {latestStageReveal.target_display_name}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 py-4">
                    <PartyPopper className="mx-auto h-12 w-12 text-white" />
                    <h1 className="text-2xl font-extrabold">เวทีจับสลากเริ่มแล้ว!</h1>
                    <p className="text-sm opacity-90">
                      รอลุ้นคนแรกบนหน้าจอผู้จัดงานได้เลย — ผลจะเด้งขึ้นมาบนหน้าจอนี้แบบสดๆ อัตโนมัติ
                    </p>
                  </div>
                )}
              </div>
            </Card>

            {/* User's Own Status / Result Card */}
            {membership.participation_type === "exchange" && (
              <Card
                className={
                  myStageResult
                    ? "border-2 border-amber-400 bg-amber-50/60 shadow-md"
                    : "border-gray-200"
                }
              >
                <CardContent className="p-5">
                  {myStageResult ? (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <Badge variant="secondary">🎯 ผลจับสลากของคุณ</Badge>
                      <p className="text-sm text-gray-600">
                        คุณ <strong>{myStageResult.drawer_display_name}</strong> จับได้ของขวัญของ
                      </p>
                      <p
                        className="text-2xl font-black"
                        style={{ color: theme.primary }}
                      >
                        {myStageResult.target_display_name}
                      </p>
                      {myStageResult.assigned_gift_number && (
                        <Badge variant="outline" className="font-mono">
                          <Hash className="h-3 w-3" />
                          หมายเลขของขวัญ #{myStageResult.assigned_gift_number}
                        </Badge>
                      )}
                      {myStageResult.target_wish_note && (
                        <p className="mt-1 text-xs text-gray-600">
                          คำใบ้: {myStageResult.target_wish_note}
                        </p>
                      )}
                    </div>
                  ) : isMyTurnNext ? (
                    <div className="flex items-center gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
                      <Sparkles className="h-6 w-6 shrink-0 text-rose-600" />
                      <div>
                        <p className="text-base font-extrabold text-rose-700">
                          🔥 ถึงคิวคุณเป็นคนจับสลากถัดไปแล้ว!
                        </p>
                        <p className="text-xs text-rose-700/80">
                          {latestStageReveal?.drawer_display_name} เพิ่งจับได้คุณ — เตรียมขึ้นเวทีรับของขวัญและจับสลากต่อได้เลย!
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-sm text-gray-700">
                      <Clock className="h-5 w-5 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-bold text-gray-900">ยังไม่ถึงคิวของคุณ — เตรียมลุ้นได้เลย!</p>
                        <p className="text-xs text-gray-500">
                          เมื่อมีคนจับได้ชื่อคุณ คุณจะเป็นคนจับสลากคิวถัดไปอัตโนมัติ!
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Live Feed List */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-base">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    รายชื่อที่จับสลากไปแล้ว
                  </span>
                  <Badge variant="secondary">
                    {stageFeed.length} / {totalExchangeCount} คน
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {stageFeed.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-400">
                    รอเปิดผลคนแรกบนหน้าจอเวที...
                  </p>
                ) : (
                  stageFeed.map((item, idx) => (
                    <div
                      key={item.drawer_member_id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-gray-200/80 bg-white px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-600">
                          {stageFeed.length - idx}
                        </span>
                        <span className="truncate font-bold text-gray-900">
                          {item.drawer_display_name}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <span
                          className="truncate font-extrabold"
                          style={{ color: theme.primary }}
                        >
                          {item.target_display_name}
                        </span>
                      </div>
                      {item.assigned_gift_number && (
                        <Badge variant="outline" className="font-mono text-[10px]">
                          #{item.assigned_gift_number}
                        </Badge>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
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
        ) : !event.self_reveal_open && !initialRevealedResult ? (
          <Card>
            <CardContent className="flex flex-col items-center py-12 text-center">
              <div
                className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl text-white"
                style={{ backgroundColor: theme.primary }}
              >
                <Lock className="h-7 w-7" />
              </div>
              <h1 className="text-lg font-bold text-gray-900">
                จับสลากเรียบร้อยแล้ว — รอผู้จัดงานกดเปิดชื่อ
              </h1>
              <p className="mt-1.5 max-w-sm text-sm text-gray-600">
                หน้านี้จะเปิดให้กดดูผลอัตโนมัติทันทีที่ผู้จัดงานกดเปิดชื่อ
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
            candidateNames={candidateNames}
            theme={theme}
            initialRevealedResult={initialRevealedResult}
          />
        )}
      </div>
    </EventThemeShell>
  );
}
