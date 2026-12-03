"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Crown,
  Gift,
  Hash,
  PartyPopper,
  RotateCcw,
  Search,
  Shield,
  ShieldOff,
  UserCheck,
  UserMinus,
  UserX,
  X,
} from "lucide-react";
import {
  updateMemberGiftStatusAction,
  updateMemberRoleAction,
  updateMemberStatusAction,
} from "@/actions/events";
import type { DbEventMember, DrawMode, EventRole, EventStatus } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface ManageMembersPanelProps {
  eventId: string;
  eventStatus: EventStatus;
  drawMode: DrawMode;
  callerRole: EventRole;
  members: DbEventMember[];
}

export function ManageMembersPanel({
  eventId,
  eventStatus,
  drawMode,
  callerRole,
  members,
}: ManageMembersPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "exchange" | "attend_only">("all");
  const [giftNumbers, setGiftNumbers] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const m of members) {
      initial[m.id] = m.brought_gift_number ? String(m.brought_gift_number) : "";
    }
    return initial;
  });
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const isHost = callerRole === "host";
  const pendingMembers = members.filter((m) => m.status === "pending");
  const kickedOrRejected = members.filter(
    (m) => m.status === "kicked" || m.status === "rejected"
  );
  const approvedMembers = members.filter((m) => {
    if (m.status !== "approved") return false;
    if (filterType !== "all" && m.participation_type !== filterType) return false;
    if (search.trim()) {
      return m.display_name.toLowerCase().includes(search.trim().toLowerCase());
    }
    return true;
  });

  const runAction = (fn: () => Promise<{ ok: boolean; error?: string }>, successMsg: string) => {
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

      {/* Pending Requests */}
      {pendingMembers.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-amber-900">
              <UserCheck className="h-5 w-5" />
              คำขอเข้าร่วมห้องที่รออนุมัติ ({pendingMembers.length})
            </CardTitle>
            <CardDescription>
              ตรวจสอบชื่อและประเภทการเข้าร่วมก่อนกดอนุมัติ
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {pendingMembers.map((m) => (
              <div
                key={m.id}
                className="flex flex-col gap-3 rounded-xl border border-amber-200/80 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarImage src={m.avatar_url ?? undefined} alt={m.display_name} />
                    <AvatarFallback>{m.display_name.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-sm font-bold text-gray-900">{m.display_name}</p>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      <Badge variant={m.participation_type === "exchange" ? "default" : "outline"}>
                        {m.participation_type === "exchange"
                          ? "ร่วมจับของขวัญ"
                          : "เข้าร่วมงานอย่างเดียว"}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPending}
                    onClick={() =>
                      runAction(
                        () => updateMemberStatusAction(eventId, m.id, "approved"),
                        `อนุมัติ ${m.display_name} เรียบร้อยแล้ว`
                      )
                    }
                  >
                    <Check className="h-4 w-4" />
                    อนุมัติ
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      runAction(
                        () => updateMemberStatusAction(eventId, m.id, "rejected"),
                        `ปฏิเสธคำขอของ ${m.display_name} แล้ว`
                      )
                    }
                  >
                    <X className="h-4 w-4" />
                    ปฏิเสธ
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Approved Members Roster + Gift Check-in + Role Management */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                สมาชิกในห้อง ({members.filter((m) => m.status === "approved").length} คน)
              </CardTitle>
              <CardDescription>
                เช็กอินการส่ง/รับของขวัญ{isHost ? ", แต่งตั้ง Event Staff" : ""} และจัดการผู้เข้าร่วม
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อสมาชิก..."
                className="h-9 pl-9 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {(
              [
                { id: "all", label: "ทั้งหมด" },
                { id: "exchange", label: "ร่วมจับของขวัญ" },
                { id: "attend_only", label: "ร่วมงานอย่างเดียว" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  filterType === tab.id
                    ? "bg-[var(--event-primary)] text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {approvedMembers.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">
              ไม่พบสมาชิกที่ตรงกับตัวกรอง
            </p>
          ) : (
            approvedMembers.map((m) => {
              const canKick =
                m.role !== "host" &&
                (isHost || (callerRole === "staff" && m.role === "participant")) &&
                !(eventStatus !== "open" && m.participation_type === "exchange");

              const canToggleStaff = isHost && m.role !== "host";

              return (
                <div
                  key={m.id}
                  className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-2xs"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={m.avatar_url ?? undefined} alt={m.display_name} />
                        <AvatarFallback>
                          {m.display_name.slice(0, 1).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-gray-900">
                            {m.display_name}
                          </p>
                          {m.role === "host" && (
                            <Badge variant="secondary">
                              <Crown className="h-3 w-3" />
                              Host
                            </Badge>
                          )}
                          {m.role === "staff" && (
                            <Badge className="bg-blue-100 text-blue-800">
                              <Shield className="h-3 w-3" />
                              Staff
                            </Badge>
                          )}
                          {m.participation_type === "exchange" ? (
                            <Badge variant="default">
                              <Gift className="h-3 w-3" />
                              จับของขวัญ
                            </Badge>
                          ) : (
                            <Badge variant="outline">
                              <PartyPopper className="h-3 w-3 text-purple-600" />
                              ร่วมงานอย่างเดียว
                            </Badge>
                          )}
                        </div>
                        {m.wish_note && (
                          <p className="mt-1 truncate text-xs text-gray-500">
                            คำใบ้: {m.wish_note}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Role & Kick actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {canToggleStaff && (
                        <Button
                          type="button"
                          size="sm"
                          variant={m.role === "staff" ? "secondary" : "outline"}
                          disabled={isPending}
                          onClick={() => {
                            const nextRole = m.role === "staff" ? "participant" : "staff";
                            runAction(
                              () => updateMemberRoleAction(eventId, m.id, nextRole),
                              nextRole === "staff"
                                ? `แต่งตั้ง ${m.display_name} เป็น Event Staff แล้ว`
                                : `ถอดถอนสิทธิ์ Event Staff ของ ${m.display_name} แล้ว`
                            );
                          }}
                        >
                          {m.role === "staff" ? (
                            <>
                              <ShieldOff className="h-3.5 w-3.5" />
                              ถอด Staff
                            </>
                          ) : (
                            <>
                              <Shield className="h-3.5 w-3.5" />
                              ตั้งเป็น Staff
                            </>
                          )}
                        </Button>
                      )}

                      {canKick && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          disabled={isPending}
                          onClick={() => {
                            if (
                              !window.confirm(
                                `ยืนยันนำ "${m.display_name}" ออกจากห้อง? (จะไม่สามารถใช้ลิงก์เดิมกลับเข้ามาได้จนกว่าจะปลด)`
                              )
                            ) {
                              return;
                            }
                            runAction(
                              () => updateMemberStatusAction(eventId, m.id, "kicked"),
                              `นำ ${m.display_name} ออกจากห้องแล้ว`
                            );
                          }}
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          เตะออก
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Gift Check-in Row (for exchange participants) */}
                  {m.participation_type === "exchange" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          runAction(
                            () =>
                              updateMemberGiftStatusAction({
                                eventId,
                                memberId: m.id,
                                giftBrought: !m.gift_brought,
                              }),
                            `อัปเดตสถานะส่งของขวัญของ ${m.display_name} แล้ว`
                          )
                        }
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          m.gift_brought
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {m.gift_brought ? "ส่งของขวัญแล้ว" : "ยังไม่ส่งของขวัญ"}
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          runAction(
                            () =>
                              updateMemberGiftStatusAction({
                                eventId,
                                memberId: m.id,
                                giftReceived: !m.gift_received,
                              }),
                            `อัปเดตสถานะรับของขวัญของ ${m.display_name} แล้ว`
                          )
                        }
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          m.gift_received
                            ? "border-blue-200 bg-blue-50 text-blue-700"
                            : "border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100"
                        }`}
                      >
                        <Gift className="h-3.5 w-3.5" />
                        {m.gift_received ? "รับของขวัญแล้ว" : "ยังไม่รับของขวัญ"}
                      </button>

                      {drawMode === "gift_number" && (
                        <div className="ml-auto flex items-center gap-1.5">
                          <Hash className="h-3.5 w-3.5 text-gray-400" />
                          <Input
                            type="number"
                            min={1}
                            max={9999}
                            disabled={eventStatus !== "open" || isPending}
                            value={giftNumbers[m.id] ?? ""}
                            onChange={(e) =>
                              setGiftNumbers((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            placeholder="เบอร์ของขวัญ"
                            className="h-8 w-28 text-xs"
                          />
                          {eventStatus === "open" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs"
                              disabled={isPending}
                              onClick={() => {
                                const raw = (giftNumbers[m.id] ?? "").trim();
                                const num = raw === "" ? null : Number(raw);
                                if (num !== null && (!Number.isInteger(num) || num <= 0)) {
                                  setFeedback({
                                    type: "err",
                                    text: "หมายเลขของขวัญต้องเป็นจำนวนเต็มบวก",
                                  });
                                  return;
                                }
                                runAction(
                                  () =>
                                    updateMemberGiftStatusAction({
                                      eventId,
                                      memberId: m.id,
                                      broughtGiftNumber: num,
                                    }),
                                  `บันทึกเบอร์ของขวัญของ ${m.display_name} แล้ว`
                                );
                              }}
                            >
                              บันทึกเบอร์
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Kicked / Rejected List (for recovery) */}
      {kickedOrRejected.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-gray-700">
              <UserX className="h-4 w-4 text-red-500" />
              รายชื่อที่ถูกนำออก / ปฏิเสธ ({kickedOrRejected.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {kickedOrRejected.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-semibold text-gray-800">{m.display_name}</span>
                  <Badge variant="destructive" className="ml-2">
                    {m.status === "kicked" ? "ถูกเตะออก" : "ถูกปฏิเสธ"}
                  </Badge>
                </div>
                {eventStatus === "open" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      runAction(
                        () => updateMemberStatusAction(eventId, m.id, "approved"),
                        `คืนสิทธิ์ให้ ${m.display_name} กลับเข้าห้องแล้ว`
                      )
                    }
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    คืนสิทธิ์เข้าห้อง
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
