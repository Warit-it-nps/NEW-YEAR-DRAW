import { requireEventAccess } from "@/lib/auth/guards";
import { normalizeThemeConfig } from "@/lib/theme";
import { EventThemeShell } from "@/components/events/event-theme-shell";
import { EventSubnav } from "@/components/events/event-subnav";
import { EventLiveSync } from "@/components/events/event-live-sync";
import { LiveStageBoard } from "@/components/events/live-stage-board";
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
