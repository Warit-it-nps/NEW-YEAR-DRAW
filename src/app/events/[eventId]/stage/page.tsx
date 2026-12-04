import Link from "next/link";
import { Lock } from "lucide-react";
import { requireEventAccess } from "@/lib/auth/guards";
import { normalizeThemeConfig } from "@/lib/theme";
import { EventThemeShell } from "@/components/events/event-theme-shell";
import { EventSubnav } from "@/components/events/event-subnav";
import { EventLiveSync } from "@/components/events/event-live-sync";
import { LiveStageBoard } from "@/components/events/live-stage-board";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DbEventMember, StageRevealItem } from "@/types/database";

export default async function EventLiveStagePage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  // Host & Event Staff (MC) can control the Live Stage screen
  const { event, membership, supabase } = await requireEventAccess(eventId, [
    "host",
    "staff",
  ]);
  const theme = normalizeThemeConfig(event.theme_config);
  const drawModeUi = theme.drawModeUi ?? "live_stage";

  if (drawModeUi === "self_draw") {
    return (
      <EventThemeShell theme={theme}>
        <div className="mx-auto max-w-xl space-y-6 px-4 py-8">
          <EventSubnav
            eventId={event.id}
            role={membership.role}
            status={event.status}
            participationType={membership.participation_type}
            drawModeUi={drawModeUi}
          />
          <Card>
            <CardContent className="flex flex-col items-center py-10 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Lock className="h-7 w-7" />
              </div>
              <h1 className="text-lg font-bold text-gray-900">
                ปิดหน้าเวทีกลางในโหมดต่างคนต่างกด
              </h1>
              <p className="mt-1.5 text-sm text-gray-600">
                เพื่อรักษาความลับของผลจับสลากทุกคน กรุณากดเปิดชื่อให้สมาชิกดูผลจากหน้าห้องหลัก
              </p>
              <Button asChild className="mt-5">
                <Link href={`/events/${event.id}`}>กลับหน้าห้อง</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </EventThemeShell>
    );
  }

  const { data: membersRaw } = await supabase
    .from("event_members")
    .select("*")
    .eq("event_id", eventId)
    .eq("status", "approved")
    .eq("participation_type", "exchange")
    .order("display_name", { ascending: true });

  const exchangeMembers = (membersRaw ?? []) as DbEventMember[];

  let initialRevealedFeed: StageRevealItem[] = [];
  if (event.status !== "open" && event.current_round > 0) {
    const { data: feedRaw } = await supabase.rpc("get_stage_draw_feed", {
      p_event_id: eventId,
    });
    initialRevealedFeed = (feedRaw ?? []) as StageRevealItem[];
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.AUTH_URL ??
    "http://localhost:3000";

  return (
    <EventThemeShell theme={theme}>
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:py-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <EventSubnav
            eventId={event.id}
            role={membership.role}
            status={event.status}
            participationType={membership.participation_type}
          />
          <EventLiveSync eventId={event.id} intervalMs={3000} />
        </div>

        <LiveStageBoard
          eventId={event.id}
          eventTitle={event.title}
          roomCode={event.room_code}
          isLocked={event.is_locked}
          appUrl={appUrl}
          eventStatus={event.status}
          drawMode={event.draw_mode}
          currentRound={event.current_round}
          isSuspended={event.is_suspended}
          callerRole={membership.role}
          budgetText={event.budget_text}
          logoUrl={event.logo_url}
          theme={theme}
          exchangeMembers={exchangeMembers}
          initialRevealedFeed={initialRevealedFeed}
        />
      </div>
    </EventThemeShell>
  );
}
