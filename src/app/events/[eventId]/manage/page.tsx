import { AlertTriangle, Shield, Users } from "lucide-react";
import { requireEventAccess } from "@/lib/auth/guards";
import { EventThemeShell } from "@/components/events/event-theme-shell";
import { EventSubnav } from "@/components/events/event-subnav";
import { EventLiveSync } from "@/components/events/event-live-sync";
import { InviteShareCard } from "@/components/events/invite-share-card";
import { ManageMembersPanel } from "@/components/events/manage-members-panel";
import { DrawControlCard } from "@/components/events/draw-control-card";
import type { DbEventMember, DrawProgressRow } from "@/types/database";

export default async function ManageEventPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const { event, membership, supabase } = await requireEventAccess(eventId, [
    "host",
    "staff",
  ]);

  const { data: membersRaw } = await supabase
    .from("event_members")
    .select("*")
    .eq("event_id", eventId)
    .order("role", { ascending: true })
    .order("joined_at", { ascending: true });

  const members = (membersRaw ?? []) as DbEventMember[];
  const eligibleExchangeCount = members.filter(
    (m) => m.status === "approved" && m.participation_type === "exchange"
  ).length;
  const pendingApprovalCount = members.filter((m) => m.status === "pending").length;
  const giftBroughtCount = members.filter(
    (m) =>
      m.status === "approved" &&
      m.participation_type === "exchange" &&
      m.gift_brought
  ).length;

  let initialDrawProgress: DrawProgressRow[] = [];
  if (event.status !== "open") {
    const { data: progressData } = await supabase.rpc("get_event_draw_progress", {
      p_event_id: eventId,
    });
    initialDrawProgress = (progressData ?? []) as DrawProgressRow[];
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.AUTH_URL ??
    "http://localhost:3000";

  return (
    <EventThemeShell theme={event.theme_config}>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:py-8">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <EventSubnav
            eventId={event.id}
            role={membership.role}
            status={event.status}
            participationType={membership.participation_type}
          />
          <EventLiveSync eventId={event.id} />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            {membership.role === "host" ? (
              <Users className="h-6 w-6" style={{ color: "var(--event-primary)" }} />
            ) : (
              <Shield className="h-6 w-6 text-blue-600" />
            )}
            <h1 className="text-2xl font-extrabold text-gray-900">
              จัดการสมาชิก & เช็กอินของขวัญ
            </h1>
          </div>
          <p className="text-sm text-gray-600">
            ห้อง: <strong>{event.title}</strong> • สิทธิ์ของคุณ:{" "}
            <strong>{membership.role === "host" ? "Host (สิทธิ์เต็ม)" : "Event Staff"}</strong>
          </p>
        </div>

        {event.is_suspended && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">ห้องนี้ถูกระงับการใช้งานโดย Global Admin</p>
              <p className="mt-0.5">
                ไม่สามารถแก้ไขข้อมูลสมาชิกหรือเริ่มจับสลากได้จนกว่าจะได้รับการปลดระงับ
                {event.suspended_reason ? ` (เหตุผล: ${event.suspended_reason})` : ""}
              </p>
            </div>
          </div>
        )}

        <DrawControlCard
          eventId={event.id}
          eventStatus={event.status}
          drawMode={event.draw_mode}
          currentRound={event.current_round}
          isSuspended={event.is_suspended}
          callerRole={membership.role}
          eligibleExchangeCount={eligibleExchangeCount}
          pendingApprovalCount={pendingApprovalCount}
          giftBroughtCount={giftBroughtCount}
          initialProgress={initialDrawProgress}
        />

        <InviteShareCard
          eventId={event.id}
          eventTitle={event.title}
          initialRoomCode={event.room_code}
          initialIsLocked={event.is_locked}
          appUrl={appUrl}
          canManageLockAndCode={true}
        />

        <ManageMembersPanel
          eventId={event.id}
          eventStatus={event.status}
          drawMode={event.draw_mode}
          callerRole={membership.role}
          members={members}
        />
      </div>
    </EventThemeShell>
  );
}
