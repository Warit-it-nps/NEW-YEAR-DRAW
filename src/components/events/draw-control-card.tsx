"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tv,
} from "lucide-react";
import { resetEventDrawAction, startEventDrawAction } from "@/actions/draw";
import type { DrawMode, DrawProgressRow, EventRole, EventStatus } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface DrawControlCardProps {
  eventId: string;
  eventStatus: EventStatus;
  drawMode: DrawMode;
  currentRound: number;
  isSuspended: boolean;
  callerRole: EventRole;
  eligibleExchangeCount: number;
  pendingApprovalCount: number;
  giftBroughtCount: number;
  initialProgress: DrawProgressRow[];
}

export function DrawControlCard({
  eventId,
  eventStatus,
  drawMode,
  currentRound,
  isSuspended,
  callerRole,
  eligibleExchangeCount,
  pendingApprovalCount,
  giftBroughtCount,
  initialProgress,
}: DrawControlCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [progress, setProgress] = useState<DrawProgressRow[]>(initialProgress);
  const [refreshingProgress, setRefreshingProgress] = useState(false);

  useEffect(() => {
    setProgress(initialProgress);
  }, [initialProgress]);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const isHost = callerRole === "host";
  const revealedCount = progress.filter((p) => p.has_revealed).length;
  const totalInRound = progress.length;
  const progressPercent =
    totalInRound > 0 ? Math.round((revealedCount / totalInRound) * 100) : 0;

  const handleRefreshProgress = async () => {
    setRefreshingProgress(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/events/${eventId}/draw/progress`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        progress?: DrawProgressRow[];
        error?: string;
      };
      if (!res.ok || !json.progress) {
        throw new Error(json.error ?? "ไม่สามารถโหลดความคืบหน้าได้");
      }
      setProgress(json.progress);
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "โหลดความคืบหน้าไม่สำเร็จ",
      });
    } finally {
      setRefreshingProgress(false);
    }
  };

  const handleStartDraw = () => {
    const modeLabel =
      drawMode === "secret_santa" ? "Secret Santa (จับคู่คน)" : "จับเบอร์ของขวัญ (1..N)";
    const ok = window.confirm(
      `ยืนยันเริ่มการจับสลากแบบ "${modeLabel}" สำหรับผู้ร่วมจับของขวัญ ${eligibleExchangeCount} คน?\n\n` +
        "• ระบบจะล็อกห้องอัตโนมัติ (ไม่รับคนเข้าวงเพิ่ม)\n" +
        "• สุ่มจับคู่แบบ Derangement 100% ล่วงหน้าบน Database การันตีไม่มีใครได้ตัวเอง\n" +
        "• สมาชิกที่เลือก 'เข้าร่วมงานอย่างเดียว' จะไม่ถูกนำมาจับสลาก"
    );
    if (!ok) return;

    setFeedback(null);
    startTransition(async () => {
      const res = await startEventDrawAction(eventId);
      if (!res.ok || !res.data) {
        setFeedback({ type: "err", text: res.error ?? "ไม่สามารถเริ่มจับสลากได้" });
        return;
      }
      setFeedback({
        type: "ok",
        text: `เริ่มจับสลากรอบที่ ${res.data.round} สำเร็จ (${res.data.participants_count} คน)! สมาชิกสามารถกดเปิดผลได้ทันที`,
      });
      router.refresh();
      await handleRefreshProgress();
    });
  };

  const handleResetDraw = () => {
    const ok = window.confirm(
      "⚠️ ยืนยันรีเซ็ตการจับสลากรอบปัจจุบัน?\n\n" +
        "ผลจับสลากของทุกคนในรอบนี้จะถูกลบออกทั้งหมด และห้องจะกลับสู่สถานะ 'เปิดรับสมาชิก' เพื่อจับสลากใหม่"
    );
    if (!ok) return;

    setFeedback(null);
    startTransition(async () => {
      const res = await resetEventDrawAction(eventId);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "ไม่สามารถรีเซ็ตการจับสลากได้" });
        return;
      }
      setProgress([]);
      setFeedback({
        type: "ok",
        text: "รีเซ็ตการจับสลากเรียบร้อยแล้ว คุณสามารถแก้ไขรายชื่อและกดเริ่มจับใหม่ได้",
      });
      router.refresh();
    });
  };

  return (
    <Card className="border-2 border-[var(--event-primary)]/30 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-5 w-5" style={{ color: "var(--event-primary)" }} />
              ศูนย์ควบคุมการจับสลาก (Draw Engine)
            </CardTitle>
            <CardDescription>
              Sattolo Derangement (CSPRNG) + PostgreSQL Row Locking • ไม่เปิดเผยผลของผู้อื่นแม้แต่ Host/Staff
            </CardDescription>
          </div>
          {currentRound > 0 && (
            <Badge variant="secondary">รอบที่ {currentRound}</Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {eventStatus === "open" ? (
          <div className="space-y-4">
            {/* Readiness Checklist */}
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-xs text-gray-500">ผู้ร่วมจับของขวัญ (Approved)</p>
                <p className="mt-1 text-xl font-extrabold text-gray-900">
                  {eligibleExchangeCount} คน
                </p>
                <p className="text-[11px] text-gray-500">ต้องมีอย่างน้อย 2 คน</p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-xs text-gray-500">เช็กอินส่งของขวัญแล้ว</p>
                <p className="mt-1 text-xl font-extrabold text-gray-900">
                  {giftBroughtCount} / {eligibleExchangeCount}
                </p>
                <p className="text-[11px] text-gray-500">ใช้เช็กหน้างาน (ไม่บังคับก่อนสุ่ม)</p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-xs text-gray-500">คำขอรออนุมัติ</p>
                <p
                  className={`mt-1 text-xl font-extrabold ${
                    pendingApprovalCount > 0 ? "text-amber-600" : "text-emerald-600"
                  }`}
                >
                  {pendingApprovalCount} คน
                </p>
                <p className="text-[11px] text-gray-500">
                  {pendingApprovalCount > 0 ? "ควรอนุมัติก่อนเริ่มสุ่ม" : "ไม่มีคำขอค้าง"}
                </p>
              </div>
            </div>

            {pendingApprovalCount > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  ยังมีคำขอเข้าร่วมห้องที่รออนุมัติอยู่ {pendingApprovalCount} คน
                  ผู้ที่ยังไม่ได้รับอนุมัติจะไม่ถูกนำเข้าวงจับสลาก
                </span>
              </div>
            )}

            {eligibleExchangeCount === 2 && (
              <p className="text-xs text-gray-500">
                หมายเหตุ: มีผู้ร่วมจับของขวัญ 2 คน ระบบจะจับคู่สลับกัน (A ↔ B) เพื่อไม่ให้ใครได้ตัวเอง
              </p>
            )}

            {isHost ? (
              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  size="lg"
                  className="w-full sm:w-auto"
                  disabled={isPending || isSuspended || eligibleExchangeCount < 2}
                  onClick={handleStartDraw}
                >
                  {isPending ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Play className="h-5 w-5" />
                  )}
                  เริ่มการจับสลากทันที ({eligibleExchangeCount} คน)
                </Button>
                <Button variant="outline" size="lg" asChild className="w-full sm:w-auto">
                  <Link href={`/events/${eventId}/stage`}>
                    <Tv className="h-5 w-5" />
                    เปิดหน้าจอเวที (Live Stage)
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-gray-500">
                  รอ Host กดปุ่มเริ่มการจับสลาก (Event Staff สามารถเปิดหน้าเวทีรอไว้ได้)
                </p>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/events/${eventId}/stage`}>
                    <Tv className="h-4 w-4" />
                    เปิดหน้าจอเวที
                  </Link>
                </Button>
              </div>
            )}
          </div>
        ) : (
          /* Drawing / Completed Progress Tracker */
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-gray-800">
                  ความคืบหน้าการเปิดผลจับสลาก
                </span>
                <span className="font-bold" style={{ color: "var(--event-primary)" }}>
                  {revealedCount} / {totalInRound} คน ({progressPercent}%)
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${progressPercent}%`,
                    background:
                      "linear-gradient(90deg, var(--event-primary), var(--event-secondary))",
                  }}
                />
              </div>
              <p className="flex items-center gap-1.5 text-xs text-gray-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                ป้องกันการแอบดูผล 100%: หน้านี้แสดงเฉพาะสถานะเปิด/ยังไม่เปิด ไม่แสดงชื่อหรือเบอร์ที่แต่ละคนจับได้
              </p>
            </div>

            {progress.length > 0 && (
              <div className="grid max-h-64 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {progress.map((row) => (
                  <div
                    key={row.member_id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-gray-200/80 bg-white px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar className="h-7 w-7">
                        <AvatarImage src={row.avatar_url ?? undefined} alt={row.display_name} />
                        <AvatarFallback>
                          {row.display_name.slice(0, 1).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-gray-900">
                          {row.display_name}
                        </p>
                        {drawMode === "gift_number" && row.brought_gift_number && (
                          <p className="text-[11px] text-gray-500">
                            ของขวัญที่นำมา: #{row.brought_gift_number}
                          </p>
                        )}
                      </div>
                    </div>

                    {row.has_revealed ? (
                      <Badge variant="success" className="shrink-0 text-[11px]">
                        <CheckCircle2 className="h-3 w-3" />
                        เปิดผลแล้ว
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="shrink-0 text-[11px]">
                        <Clock className="h-3 w-3" />
                        รอเปิดผล
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
              <Button size="sm" asChild>
                <Link href={`/events/${eventId}/stage`}>
                  <Tv className="h-3.5 w-3.5" />
                  เปิดหน้าจอเวทีจับทีละคน (Live Stage)
                </Link>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={refreshingProgress}
                onClick={handleRefreshProgress}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingProgress ? "animate-spin" : ""}`}
                />
                อัปเดตสถานะล่าสุด
              </Button>

              {isHost && !isSuspended && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="ml-auto text-red-600 hover:bg-red-50 hover:text-red-700"
                  disabled={isPending}
                  onClick={handleResetDraw}
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  รีเซ็ตการจับสลาก
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
