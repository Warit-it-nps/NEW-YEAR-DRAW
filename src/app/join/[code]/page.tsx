import Link from "next/link";
import {
  Calendar,
  Gift,
  Hash,
  Lock,
  ScrollText,
  Users,
  Wallet,
  Clock,
  Ban,
  ArrowRight,
  AlertCircle,
} from "lucide-react";
import { auth } from "@/lib/auth/auth";
import {
  createSupabaseAnonClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { normalizeRoomCode } from "@/lib/utils";
import { EventThemeShell } from "@/components/events/event-theme-shell";
import { JoinEventForm } from "@/components/events/join-event-form";
import { LoginButtons } from "@/components/auth/login-buttons";
import { RoomCodeForm } from "@/components/room-code-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DbEventMember, EventPreview } from "@/types/database";

export default async function JoinByCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code: rawCode } = await params;
  const code = normalizeRoomCode(rawCode);

  const anonSupabase = createSupabaseAnonClient();
  let preview: EventPreview | null = null;

  if (code.length === 6) {
    const { data } = await anonSupabase.rpc("preview_event_by_code", {
      p_room_code: code,
    });
    const rows = (data ?? []) as EventPreview[];
    preview = rows[0] ?? null;
  }

  if (!preview) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <Card className="text-center shadow-md">
          <CardHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle>ไม่พบห้องจับสลาก</CardTitle>
            <CardDescription>
              รหัสห้อง <span className="font-mono font-bold">{rawCode}</span>{" "}
              อาจไม่ถูกต้อง ถูกรีเซ็ตเป็นรหัสใหม่ หรือห้องถูกระงับแล้ว
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <RoomCodeForm />
            <Button variant="ghost" size="sm" asChild>
              <Link href="/">← กลับหน้าแรก</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const session = await auth();
  let existingMembership: DbEventMember | null = null;

  if (session?.user?.id && !session.user.isBanned) {
    const userSupabase = await createSupabaseServerClient(
      session.user.id,
      session.user.globalRole
    );
    const { data } = await userSupabase
      .from("event_members")
      .select("*")
      .eq("event_id", preview.id)
      .eq("user_id", session.user.id)
      .maybeSingle();
    existingMembership = (data as DbEventMember | null) ?? null;
  }

  const formattedDate = preview.event_date
    ? new Intl.DateTimeFormat("th-TH", {
        dateStyle: "long",
        timeStyle: "short",
      }).format(new Date(preview.event_date))
    : null;

  return (
    <EventThemeShell theme={preview.theme_config}>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:py-10">
        {/* Dynamic Branded Hero Card */}
        <Card className="overflow-hidden border-0 shadow-lg">
          {preview.banner_url ? (
            <div className="relative h-44 w-full sm:h-56">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview.banner_url}
                alt={preview.title}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 flex items-end gap-3.5 text-white">
                {preview.logo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={preview.logo_url}
                    alt="โลโก้ห้อง"
                    className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white/80 bg-white object-cover shadow-md"
                  />
                )}
                <div className="min-w-0">
                  <Badge className="mb-1.5 bg-white/20 text-white backdrop-blur-xs">
                    Invite-Only Room
                  </Badge>
                  <h1 className="truncate text-2xl font-extrabold sm:text-3xl">
                    {preview.title}
                  </h1>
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
                {preview.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={preview.logo_url}
                    alt="โลโก้ห้อง"
                    className="h-16 w-16 shrink-0 rounded-2xl border-2 border-white/80 bg-white object-cover shadow-md"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs">
                    <Gift className="h-7 w-7 text-white" />
                  </div>
                )}
                <div className="min-w-0">
                  <Badge className="mb-1.5 bg-white/20 text-white">
                    คำเชิญเข้าร่วมห้องจับสลาก
                  </Badge>
                  <h1 className="text-2xl font-extrabold sm:text-3xl">
                    {preview.title}
                  </h1>
                </div>
              </div>
            </div>
          )}

          <CardContent className="space-y-4 p-5 sm:p-6">
            {preview.description && (
              <p className="text-sm leading-relaxed text-gray-600">
                {preview.description}
              </p>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-center gap-2.5 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
                {preview.draw_mode === "secret_santa" ? (
                  <Gift className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                ) : (
                  <Hash className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                )}
                <span>
                  โหมด:{" "}
                  <strong>
                    {preview.draw_mode === "secret_santa"
                      ? "Secret Santa (จับคู่คน)"
                      : "จับเบอร์ของขวัญ"}
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
                <Users className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                <span>
                  ผู้เข้าร่วมแล้ว <strong>{preview.member_count} คน</strong>
                </span>
              </div>

              {preview.budget_text && (
                <div className="flex items-center gap-2.5 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
                  <Wallet className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                  <span>
                    งบของขวัญ: <strong>{preview.budget_text}</strong>
                  </span>
                </div>
              )}

              {formattedDate && (
                <div className="flex items-center gap-2.5 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
                  <Calendar className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
                  <span className="truncate">{formattedDate}</span>
                </div>
              )}
            </div>

            {preview.rules_text && (
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-500">
                  <ScrollText className="h-3.5 w-3.5" />
                  กติกาประจำกลุ่ม
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-gray-700">
                  {preview.rules_text}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Action Card: Depends on Auth + Membership + Room Lock */}
        <Card className="shadow-md">
          <CardHeader>
            <CardTitle className="text-lg">เข้าร่วมห้องนี้</CardTitle>
            <CardDescription>
              {!session?.user
                ? "เข้าสู่ระบบด้วย LINE หรือ Google ก่อนเข้าร่วมห้อง"
                : "ยืนยันข้อมูลของคุณเพื่อเข้าสู่ห้องจับสลาก"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!session?.user ? (
              <LoginButtons callbackUrl={`/join/${code}`} />
            ) : existingMembership?.status === "approved" ? (
              <div className="space-y-4 text-center">
                <p className="text-sm text-gray-600">
                  คุณเป็นสมาชิกของห้องนี้แล้วในชื่อ{" "}
                  <strong className="text-gray-900">
                    {existingMembership.display_name}
                  </strong>
                </p>
                <Button size="lg" asChild className="w-full">
                  <Link href={`/events/${preview.id}`}>
                    เข้าสู่หน้าห้องจับสลาก
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            ) : existingMembership?.status === "pending" ? (
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <Clock className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-bold">ส่งคำขอเข้าร่วมแล้ว (รออนุมัติ)</p>
                  <p className="mt-1">
                    กรุณารอ Host หรือ Event Staff กดอนุมัติคำขอของคุณ
                  </p>
                  <Button variant="outline" size="sm" asChild className="mt-3">
                    <Link href={`/events/${preview.id}`}>เช็กสถานะห้อง</Link>
                  </Button>
                </div>
              </div>
            ) : existingMembership?.status === "kicked" ? (
              <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <Ban className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-bold">ไม่สามารถเข้าร่วมห้องนี้ได้</p>
                  <p className="mt-1">
                    คุณถูกนำออกจากห้องนี้แล้ว กรุณาติดต่อผู้จัดงานหากเป็นการเข้าใจผิด
                  </p>
                </div>
              </div>
            ) : preview.is_locked ? (
              <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-gray-500" />
                <div>
                  <p className="font-bold">ห้องนี้ปิดรับผู้เข้าร่วมเพิ่มแล้ว (Locked)</p>
                  <p className="mt-1 text-gray-600">
                    ผู้จัดงานหรือทีมงานได้ล็อกห้องไว้ชั่วคราว กรุณาติดต่อผู้จัดงานเพื่อปลดล็อก
                  </p>
                </div>
              </div>
            ) : (
              <JoinEventForm
                roomCode={code}
                eventStatus={preview.status}
                requireApproval={preview.require_approval}
                defaultDisplayName={session.user.name ?? "ผู้เข้าร่วม"}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </EventThemeShell>
  );
}
