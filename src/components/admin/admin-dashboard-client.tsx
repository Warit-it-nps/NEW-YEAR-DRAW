"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Gift,
  Lock,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import {
  deleteEventAsAdminAction,
  setEventSuspensionAction,
  setUserBanAction,
} from "@/actions/admin";
import type { DbEvent, DbUser } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export interface AdminEventRow extends DbEvent {
  host_name: string;
  member_count: number;
}

export interface AdminAuditLogRow {
  id: string;
  event_id: string | null;
  event_title: string | null;
  actor_name: string | null;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface AdminDashboardClientProps {
  currentAdminId: string;
  events: AdminEventRow[];
  users: DbUser[];
  auditLogs: AdminAuditLogRow[];
}

export function AdminDashboardClient({
  currentAdminId,
  events,
  users,
  auditLogs,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"events" | "users" | "logs">("events");
  const [eventSearch, setEventSearch] = useState("");
  const [eventFilter, setEventFilter] = useState<"all" | "active" | "suspended">("all");
  const [userSearch, setUserSearch] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const suspendedEventsCount = events.filter((e) => e.is_suspended).length;
  const bannedUsersCount = users.filter((u) => u.is_banned).length;

  const filteredEvents = events.filter((ev) => {
    if (eventFilter === "active" && ev.is_suspended) return false;
    if (eventFilter === "suspended" && !ev.is_suspended) return false;
    if (eventSearch.trim()) {
      const q = eventSearch.trim().toLowerCase();
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.room_code.toLowerCase().includes(q) ||
        ev.host_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredUsers = users.filter((u) => {
    if (!userSearch.trim()) return true;
    const q = userSearch.trim().toLowerCase();
    return (
      u.display_name.toLowerCase().includes(q) ||
      (u.email?.toLowerCase().includes(q) ?? false)
    );
  });

  const runAction = (
    fn: () => Promise<{ ok: boolean; error?: string }>,
    successMsg: string
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "ดำเนินการไม่สำเร็จ" });
        return;
      }
      setFeedback({ type: "ok", text: successMsg });
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">ห้องทั้งหมด</p>
            <p className="mt-1 text-2xl font-extrabold text-gray-900">{events.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">ห้องที่ถูกระงับ</p>
            <p className="mt-1 text-2xl font-extrabold text-red-600">
              {suspendedEventsCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">ผู้ใช้งานทั้งหมด</p>
            <p className="mt-1 text-2xl font-extrabold text-gray-900">{users.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">บัญชีถูกระงับ</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-600">
              {bannedUsersCount}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: "events", label: `จัดการห้อง (${events.length})`, icon: Gift },
            { id: "users", label: `ผู้ใช้งาน (${users.length})`, icon: Users },
            { id: "logs", label: `Audit Logs (${auditLogs.length})`, icon: Activity },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? "bg-gray-900 text-white"
                  : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Events Moderation */}
      {activeTab === "events" && (
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">รายการห้องจับสลากทั้งระบบ</CardTitle>
                <CardDescription>
                  ตรวจสอบและระงับห้องที่ละเมิดกฎได้ทันที (ไม่แสดงผลจับคู่ของสมาชิก)
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="ค้นหาชื่อห้อง / โค้ด / Host..."
                  className="h-9 pl-9 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {(
                [
                  { id: "all", label: "ทั้งหมด" },
                  { id: "active", label: "ปกติ" },
                  { id: "suspended", label: "ถูกระงับ" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setEventFilter(f.id)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold ${
                    eventFilter === f.id
                      ? "bg-rose-600 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            {filteredEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">
                ไม่พบห้องที่ตรงกับเงื่อนไข
              </p>
            ) : (
              filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className={`rounded-xl border p-4 ${
                    ev.is_suspended
                      ? "border-red-200 bg-red-50/40"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-gray-900">
                          {ev.title}
                        </h3>
                        <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-xs font-bold text-gray-700">
                          {ev.room_code}
                        </span>
                        {ev.is_suspended ? (
                          <Badge variant="destructive">
                            <AlertTriangle className="h-3 w-3" />
                            ถูกระงับ
                          </Badge>
                        ) : (
                          <Badge variant="success">
                            <CheckCircle2 className="h-3 w-3" />
                            ปกติ ({ev.status})
                          </Badge>
                        )}
                        {ev.is_locked && (
                          <Badge variant="outline">
                            <Lock className="h-3 w-3" />
                            Locked
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs text-gray-600">
                        Host: <strong>{ev.host_name}</strong> • สมาชิกอนุมัติแล้ว{" "}
                        <strong>{ev.member_count} คน</strong> • โหมด:{" "}
                        {ev.draw_mode === "secret_santa"
                          ? "Secret Santa"
                          : "จับเบอร์ของขวัญ"}
                      </p>

                      {ev.is_suspended && ev.suspended_reason && (
                        <p className="text-xs font-medium text-red-700">
                          เหตุผลที่ระงับ: {ev.suspended_reason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {ev.is_suspended ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() =>
                            runAction(
                              () =>
                                setEventSuspensionAction({
                                  eventId: ev.id,
                                  isSuspended: false,
                                }),
                              `ปลดระงับห้อง "${ev.title}" เรียบร้อยแล้ว`
                            )
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          ปลดระงับ
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={isPending}
                          onClick={() => {
                            const reason = window.prompt(
                              `ระบุเหตุผลในการระงับห้อง "${ev.title}":`,
                              "ละเมิดข้อกำหนดการใช้งาน"
                            );
                            if (reason === null) return;
                            runAction(
                              () =>
                                setEventSuspensionAction({
                                  eventId: ev.id,
                                  isSuspended: true,
                                  reason,
                                }),
                              `ระงับห้อง "${ev.title}" เรียบร้อยแล้ว`
                            );
                          }}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          ระงับห้อง
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        disabled={isPending}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `⚠️ ยืนยันลบห้อง "${ev.title}" ถาวรพร้อมข้อมูลและรูปภาพทั้งหมด?`
                            )
                          ) {
                            return;
                          }
                          runAction(
                            () => deleteEventAsAdminAction(ev.id),
                            `ลบห้อง "${ev.title}" ถาวรแล้ว`
                          );
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        ลบถาวร
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 2: Users Moderation */}
      {activeTab === "users" && (
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">ผู้ใช้งานในระบบ</CardTitle>
                <CardDescription>
                  ระงับหรือปลดแบนบัญชีที่มีพฤติกรรมไม่เหมาะสม
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="ค้นหาชื่อหรืออีเมล..."
                  className="h-9 pl-9 text-sm"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-2.5">
            {filteredUsers.map((u) => {
              const isSelf = u.id === currentAdminId;
              const isOtherAdmin = u.global_role === "global_admin";
              return (
                <div
                  key={u.id}
                  className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-9 w-9">
                      <AvatarImage src={u.avatar_url ?? undefined} alt={u.display_name} />
                      <AvatarFallback>
                        {u.display_name.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-gray-900">
                          {u.display_name}
                        </p>
                        {isOtherAdmin && (
                          <Badge variant="secondary">
                            <Shield className="h-3 w-3" />
                            Super Admin
                          </Badge>
                        )}
                        {u.is_banned && <Badge variant="destructive">Banned</Badge>}
                      </div>
                      <p className="truncate text-xs text-gray-500">
                        {u.email ?? "(LINE Login — ไม่มีอีเมล)"}
                      </p>
                    </div>
                  </div>

                  {!isSelf && !isOtherAdmin && (
                    <Button
                      type="button"
                      size="sm"
                      variant={u.is_banned ? "outline" : "destructive"}
                      disabled={isPending}
                      onClick={() => {
                        const nextBan = !u.is_banned;
                        if (
                          nextBan &&
                          !window.confirm(`ยืนยันระงับบัญชี "${u.display_name}"?`)
                        ) {
                          return;
                        }
                        runAction(
                          () => setUserBanAction({ userId: u.id, isBanned: nextBan }),
                          nextBan
                            ? `ระงับบัญชี ${u.display_name} แล้ว`
                            : `ปลดแบนบัญชี ${u.display_name} แล้ว`
                        );
                      }}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      {u.is_banned ? "ปลดแบน" : "ระงับบัญชี"}
                    </Button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Tab 3: System Audit Logs */}
      {activeTab === "logs" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Audit Logs ล่าสุด (50 รายการ)</CardTitle>
            <CardDescription>
              บันทึกเหตุการณ์สำคัญ เช่น สร้างห้อง สุ่มโค้ดใหม่ เริ่ม/รีเซ็ตจับสลาก และระงับห้อง
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {auditLogs.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">ยังไม่มีบันทึก</p>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 rounded-xl border border-gray-200/80 bg-gray-50/70 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {log.action}
                      </Badge>
                      {log.event_title && (
                        <span className="font-bold text-gray-900">{log.event_title}</span>
                      )}
                      {log.actor_name && (
                        <span className="text-gray-600">โดย {log.actor_name}</span>
                      )}
                    </div>
                    {Object.keys(log.metadata ?? {}).length > 0 && (
                      <p className="font-mono text-[11px] text-gray-500">
                        {JSON.stringify(log.metadata)}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-gray-400">
                    {new Intl.DateTimeFormat("th-TH", {
                      dateStyle: "short",
                      timeStyle: "medium",
                    }).format(new Date(log.created_at))}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
