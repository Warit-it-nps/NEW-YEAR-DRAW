import Link from "next/link";
import {
  Plus,
  Gift,
  Users,
  Crown,
  Shield,
  Lock,
  Clock,
  AlertTriangle,
  ArrowRight,
  PartyPopper,
} from "lucide-react";
import { requireAuth } from "@/lib/auth/guards";
import { normalizeThemeConfig } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RoomCodeForm } from "@/components/room-code-form";
import type { DbEvent, DbEventMember } from "@/types/database";

interface MembershipWithEvent extends DbEventMember {
  events: DbEvent | null;
}

const ROLE_LABELS: Record<DbEventMember["role"], string> = {
  host: "Host (ผู้สร้างห้อง)",
  staff: "Event Staff",
  participant: "ผู้เข้าร่วม",
};

const STATUS_LABELS: Record<DbEvent["status"], { label: string; variant: "default" | "secondary" | "success" }> = {
  open: { label: "เปิดรับสมาชิก", variant: "secondary" },
  drawing: { label: "กำลังจับสลาก", variant: "default" },
  completed: { label: "จับสลากครบแล้ว", variant: "success" },
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; deleted?: string }>;
}) {
  const { user, supabase } = await requireAuth("/dashboard");
  const params = await searchParams;

  // Strict RLS query: returns ONLY rooms this user belongs to
  const { data: membershipsRaw } = await supabase
    .from("event_members")
    .select("*, events(*)")
    .eq("user_id", user.id)
    .in("status", ["approved", "pending"])
    .order("joined_at", { ascending: false });

  const rooms = ((membershipsRaw ?? []) as unknown as MembershipWithEvent[]).filter(
    (m) => m.events !== null
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      {params.error === "Forbidden" && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          คุณไม่มีสิทธิ์เข้าถึงหน้าที่ร้องขอ
        </div>
      )}
      {params.error === "RoomNotFound" && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          ไม่พบห้องที่ต้องการ หรือคุณไม่ได้เป็นสมาชิกในห้องดังกล่าว
        </div>
      )}
      {params.deleted === "1" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          ลบห้องจับสลากเรียบร้อยแล้ว
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 sm:text-3xl">
            ห้องจับสลากของฉัน
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            สวัสดีคุณ {user.name ?? "ผู้ใช้งาน"} — ข้อมูลแต่ละห้องแยกขาดจากกัน 100%
          </p>
        </div>
        <Button size="lg" asChild className="w-full sm:w-auto">
          <Link href="/events/new">
            <Plus className="h-5 w-5" />
            สร้างห้องจับสลากใหม่
          </Link>
        </Button>
      </div>

      {/* Quick Join by Room Code */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">เข้าร่วมห้องด้วยรหัส 6 หลัก</CardTitle>
          <CardDescription>
            ได้รับรหัสห้องหรือลิงก์เชิญจากเพื่อน? กรอกรหัสเพื่อดูธีมและเข้าร่วมห้อง
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RoomCodeForm />
        </CardContent>
      </Card>

      {/* My Rooms Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">
            ห้องที่คุณเข้าร่วม ({rooms.length})
          </h2>
        </div>

        {rooms.length === 0 ? (
          <Card className="border-dashed border-gray-300 bg-white/70">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <Gift className="h-7 w-7" />
              </div>
              <h3 className="text-base font-bold text-gray-900">
                ยังไม่มีห้องจับสลาก
              </h3>
              <p className="mt-1 max-w-sm text-sm text-gray-500">
                เริ่มสร้างห้องจับสลากให้กลุ่มของคุณ หรือกรอกรหัสห้อง 6 หลักด้านบนเพื่อเข้าร่วมห้องของเพื่อน
              </p>
              <Button asChild className="mt-5">
                <Link href="/events/new">
                  <Plus className="h-4 w-4" />
                  สร้างห้องแรกของคุณ
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {rooms.map((membership) => {
              const event = membership.events!;
              const theme = normalizeThemeConfig(event.theme_config);
              const statusInfo = STATUS_LABELS[event.status];

              return (
                <Link
                  key={event.id}
                  href={`/events/${event.id}`}
                  className="group block focus:outline-none"
                >
                  <Card className="h-full overflow-hidden transition-all duration-150 group-hover:-translate-y-0.5 group-hover:shadow-md">
                    {/* Dynamic Theme Accent Bar */}
                    <div
                      className="h-2.5 w-full"
                      style={{
                        background: `linear-gradient(90deg, ${theme.primary}, ${theme.secondary})`,
                      }}
                    />
                    <CardContent className="flex h-[calc(100%-0.625rem)] flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {event.logo_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={event.logo_url}
                                alt={event.title}
                                className="h-11 w-11 shrink-0 rounded-xl border border-gray-200 object-cover"
                              />
                            ) : (
                              <div
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                                style={{ backgroundColor: theme.primary }}
                              >
                                <Gift className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <h3 className="truncate text-base font-bold text-gray-900 group-hover:text-rose-600">
                                {event.title}
                              </h3>
                              <p className="text-xs text-gray-500">
                                {event.draw_mode === "secret_santa"
                                  ? "Secret Santa (จับคู่คน)"
                                  : "จับเบอร์ของขวัญ"}
                                {event.budget_text ? ` • ${event.budget_text}` : ""}
                              </p>
                            </div>
                          </div>
                          <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-gray-700" />
                        </div>

                        {/* Status & Role Badges */}
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {event.is_suspended ? (
                            <Badge variant="destructive">
                              <AlertTriangle className="h-3 w-3" />
                              ห้องถูกระงับ
                            </Badge>
                          ) : (
                            <Badge variant={statusInfo.variant}>
                              {statusInfo.label}
                            </Badge>
                          )}

                          <Badge variant="outline">
                            {membership.role === "host" && <Crown className="h-3 w-3 text-amber-500" />}
                            {membership.role === "staff" && <Shield className="h-3 w-3 text-blue-600" />}
                            {membership.role === "participant" && <Users className="h-3 w-3 text-gray-500" />}
                            {ROLE_LABELS[membership.role]}
                          </Badge>

                          {membership.status === "pending" && (
                            <Badge variant="secondary">
                              <Clock className="h-3 w-3" />
                              รออนุมัติ
                            </Badge>
                          )}

                          {membership.participation_type === "attend_only" && (
                            <Badge variant="outline">
                              <PartyPopper className="h-3 w-3 text-purple-600" />
                              ร่วมงานอย่างเดียว
                            </Badge>
                          )}

                          {event.is_locked && (
                            <Badge variant="outline">
                              <Lock className="h-3 w-3" />
                              ล็อกห้อง
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-500">
                        <span>
                          ชื่อในห้อง: <strong className="text-gray-800">{membership.display_name}</strong>
                        </span>
                        {(membership.role === "host" || membership.role === "staff") && (
                          <span className="font-mono font-semibold text-gray-700">
                            CODE: {event.room_code}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
