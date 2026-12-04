import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Gift,
  Hash,
  PartyPopper,
  ScrollText,
  Shield,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { requireEventAccess } from "@/lib/auth/guards";
import { normalizeThemeConfig } from "@/lib/theme";
import { EventThemeShell } from "@/components/events/event-theme-shell";
import { EventSubnav } from "@/components/events/event-subnav";
import { EventLiveSync } from "@/components/events/event-live-sync";
import { InviteShareCard } from "@/components/events/invite-share-card";
import { MyProfileCard } from "@/components/events/my-profile-card";
import { DrawControlCard } from "@/components/events/draw-control-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DbEventMember, DrawProgressRow } from "@/types/database";

export default async function EventRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { eventId } = await params;
  const query = await searchParams;
  const { event, membership, supabase } = await requireEventAccess(eventId);
  const theme = normalizeThemeConfig(event.theme_config);
  const drawModeUi = theme.drawModeUi ?? "live_stage";
  const isSelfDraw = drawModeUi === "self_draw";

  const isManager =
    membership.status === "approved" &&
    (membership.role === "host" || membership.role === "staff");

  // Fetch approved members ONLY if user is approved (RLS enforces this too!)
  let approvedMembers: DbEventMember[] = [];
  let pendingApprovalCount = 0;
  let initialDrawProgress: DrawProgressRow[] = [];

  if (membership.status === "approved") {
    const { data } = await supabase
      .from("event_members")
      .select("*")
      .eq("event_id", eventId)
      .order("role", { ascending: true })
      .order("joined_at", { ascending: true });

    const allVisible = (data ?? []) as DbEventMember[];
    approvedMembers = allVisible.filter((m) => m.status === "approved");
    pendingApprovalCount = allVisible.filter((m) => m.status === "pending").length;

    if (isManager && event.status !== "open") {
      const { data: progressData } = await supabase.rpc("get_event_draw_progress", {
        p_event_id: eventId,
      });
      initialDrawProgress = (progressData ?? []) as DrawProgressRow[];
    }
  }

  const exchangeCount = approvedMembers.filter(
    (m) => m.participation_type === "exchange"
  ).length;
  const giftBroughtCount = approvedMembers.filter(
    (m) => m.participation_type === "exchange" && m.gift_brought
  ).length;
  const attendOnlyCount = approvedMembers.filter(
    (m) => m.participation_type === "attend_only"
  ).length;

  const formattedDate = event.event_date
    ? new Intl.DateTimeFormat("th-TH", {
        dateStyle: "long",
        timeStyle: "short",
      }).format(new Date(event.event_date))
    : null;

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
            drawModeUi={drawModeUi}
          />
          <EventLiveSync eventId={event.id} />
        </div>

        {query.error === "Forbidden" && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          >
            คุณไม่มีสิทธิ์เข้าถึงหน้าจัดการดังกล่าวในห้องนี้
          </div>
        )}

        {event.is_suspended && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">ห้องนี้ถูกระงับการใช้งานโดยผู้ดูแลระบบ</p>
              {event.suspended_reason && (
                <p className="mt-1">เหตุผล: {event.suspended_reason}</p>
              )}
            </div>
          </div>
        )}

        {/* Dynamic Branded Header Banner */}
        <Card className="overflow-hidden border-0 shadow-md">
          {event.banner_url ? (
            <div className="relative h-44 w-full sm:h-56">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.banner_url}
                alt={event.title}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 flex items-end gap-3.5 text-white">
                {event.logo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={event.logo_url}
                    alt="โลโก้ห้อง"
                    className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white/85 bg-white object-cover shadow-md"
                  />
                )}
                <div className="min-w-0">
                  <h1 className="truncate text-2xl font-extrabold sm:text-3xl">
                    {event.title}
                  </h1>
                  {event.description && (
                    <p className="mt-0.5 line-clamp-2 text-xs opacity-90 sm:text-sm">
                      {event.description}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div
              className="p-6 text-white sm:p-8"
              style={{
                background:
                  "linear-gradient(135deg, var(--event-primary), var(--event-secondary))",
              }}
            >
              <div className="flex items-center gap-4">
                {event.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={event.logo_url}
                    alt="โลโก้ห้อง"
                    className="h-16 w-16 shrink-0 rounded-2xl border-2 border-white/85 bg-white object-cover shadow-md"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                    <Gift className="h-7 w-7 text-white" />
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="text-2xl font-extrabold sm:text-3xl">{event.title}</h1>
                  {event.description && (
                    <p className="mt-1 text-sm opacity-90">{event.description}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
                {event.draw_mode === "secret_santa" ? (
                  <Gift className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                ) : (
                  <Hash className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                )}
                <span className="truncate font-semibold">
                  {event.draw_mode === "secret_santa"
                    ? "Secret Santa"
                    : "จับเบอร์ของขวัญ"}
                </span>
              </div>

              {event.budget_text && (
                <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
                  <Wallet className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                  <span className="truncate font-semibold">{event.budget_text}</span>
                </div>
              )}

              {formattedDate && (
                <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
                  <Calendar className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                  <span className="truncate text-xs font-semibold sm:text-sm">
                    {formattedDate}
                  </span>
                </div>
              )}
            </div>

            {event.rules_text && (
              <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-4">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-500">
                  <ScrollText className="h-3.5 w-3.5" />
                  กติกาประจำกลุ่ม
                </p>
                <p className="whitespace-pre-line text-sm leading-relaxed text-gray-700">
                  {event.rules_text}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pending Approval Gate */}
        {membership.status === "pending" ? (
          <Card className="border-amber-200 bg-amber-50/70">
            <CardContent className="flex items-start gap-3 p-6 text-amber-900">
              <Clock className="mt-0.5 h-6 w-6 shrink-0" />
              <div>
                <h2 className="text-base font-bold">
                  กำลังรอผู้จัดงานหรือทีมงานอนุมัติคำขอเข้าร่วม
                </h2>
                <p className="mt-1 text-sm">
                  คุณขอเข้าร่วมในชื่อ <strong>{membership.display_name}</strong> (
                  {membership.participation_type === "exchange"
                    ? "ร่วมจับของขวัญ"
                    : "เข้าร่วมงานอย่างเดียว"}
                  ) เมื่อได้รับอนุมัติแล้วคุณจะเห็นรายชื่อเพื่อนและเข้าร่วมจับสลากได้ทันที
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Draw Status CTA Banner */}
            <Card className="border-2 border-[var(--event-primary)]/25">
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: "var(--event-primary)" }}
                  >
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-gray-900">
                      {event.status === "open"
                        ? "รอเริ่มจับสลาก"
                        : isSelfDraw && !event.self_reveal_open
                        ? "จับสลากแล้ว — รอผู้จัดงานเปิดชื่อ"
                        : event.status === "drawing"
                        ? "กำลังจับสลาก!"
                        : "จับสลากครบทุกคนแล้ว!"}
                    </h2>
                    <p className="mt-0.5 text-sm text-gray-600">
                      {membership.participation_type === "attend_only"
                        ? "ร่วมงานอย่างเดียว (ไม่จับสลาก)"
                        : event.status === "open"
                        ? `ผู้ร่วมจับของขวัญ ${exchangeCount} คน`
                        : isSelfDraw && !event.self_reveal_open
                        ? "เมื่อผู้จัดงานกดเปิดชื่อ คุณจะสามารถกดดูผลได้ทันที"
                        : "กดเข้าหน้าลุ้นผลได้เลย"}
                    </p>
                  </div>
                </div>

                {event.status !== "open" && !event.is_suspended && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {isManager && !isSelfDraw && (
                      <Button size="lg" asChild>
                        <Link href={`/events/${event.id}/stage`}>
                          <Sparkles className="h-4 w-4" />
                          เปิดเวทีจับสลาก
                        </Link>
                      </Button>
                    )}
                    {(membership.participation_type === "exchange" || (!isManager && !isSelfDraw)) && (
                      <Button
                        size="lg"
                        variant={isManager && !isSelfDraw ? "outline" : "default"}
                        asChild
                      >
                        <Link href={`/events/${event.id}/draw`}>
                          <Gift className="h-4 w-4" />
                          {isSelfDraw && !event.self_reveal_open ? "รอเปิดชื่อ" : "หน้าลุ้นผล"}
                        </Link>
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Host / Staff Draw Control Center & Progress Tracker */}
            {isManager && (
              <DrawControlCard
                eventId={event.id}
                eventStatus={event.status}
                drawMode={event.draw_mode}
                drawModeUi={drawModeUi}
                selfRevealOpen={event.self_reveal_open}
                currentRound={event.current_round}
                isSuspended={event.is_suspended}
                callerRole={membership.role}
                eligibleExchangeCount={exchangeCount}
                pendingApprovalCount={pendingApprovalCount}
                giftBroughtCount={giftBroughtCount}
                initialProgress={initialDrawProgress}
              />
            )}

            {/* Invite & Share Card for Host / Staff */}
            {isManager && !event.is_suspended && (
              <InviteShareCard
                eventId={event.id}
                eventTitle={event.title}
                initialRoomCode={event.room_code}
                initialIsLocked={event.is_locked}
                appUrl={appUrl}
                canManageLockAndCode={isManager}
              />
            )}

            {/* Own Profile Editor */}
            <MyProfileCard
              eventId={event.id}
              eventStatus={event.status}
              isSuspended={event.is_suspended}
              membership={membership}
            />

            {/* Approved Members List */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Users className="h-5 w-5" style={{ color: "var(--event-primary)" }} />
                      ผู้เข้าร่วมในห้อง ({approvedMembers.length} คน)
                    </CardTitle>
                    <CardDescription>
                      ร่วมจับของขวัญ {exchangeCount} คน • เข้าร่วมงานอย่างเดียว{" "}
                      {attendOnlyCount} คน
                    </CardDescription>
                  </div>
                  {isManager && (
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/events/${event.id}/manage`}>จัดการสมาชิก</Link>
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {approvedMembers.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-gray-200/80 bg-white p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="h-9 w-9">
                          <AvatarImage src={m.avatar_url ?? undefined} alt={m.display_name} />
                          <AvatarFallback>
                            {m.display_name.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-gray-900">
                              {m.display_name}
                            </p>
                            {m.role === "host" && (
                              <Crown
                                className="h-3.5 w-3.5 shrink-0 text-amber-500"
                                aria-label="Host"
                              />
                            )}
                            {m.role === "staff" && (
                              <Shield
                                className="h-3.5 w-3.5 shrink-0 text-blue-600"
                                aria-label="Event Staff"
                              />
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            {m.participation_type === "exchange" ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-600">
                                <Gift className="h-3 w-3" style={{ color: "var(--event-primary)" }} />
                                จับของขวัญ
                                {m.brought_gift_number ? ` (#${m.brought_gift_number})` : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-purple-700">
                                <PartyPopper className="h-3 w-3" />
                                ร่วมงานอย่างเดียว
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {m.participation_type === "exchange" && m.gift_brought && (
                        <Badge variant="success" className="shrink-0">
                          <CheckCircle2 className="h-3 w-3" />
                          ส่งของแล้ว
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </EventThemeShell>
  );
}
