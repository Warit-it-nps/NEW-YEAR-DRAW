"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  LockOpen,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Tv,
} from "lucide-react";
import {
  resetEventDrawAction,
  setSelfRevealOpenAction,
  startEventDrawAction,
} from "@/actions/draw";
import type {
  DrawExperience,
  DrawMode,
  DrawProgressRow,
  EventRole,
  EventStatus,
} from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface DrawControlCardProps {
  eventId: string;
  eventStatus: EventStatus;
  drawMode: DrawMode;
  drawModeUi: DrawExperience;
  selfRevealOpen: boolean;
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
  drawModeUi,
  selfRevealOpen,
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
  const [isRevealOpen, setIsRevealOpen] = useState(selfRevealOpen);
  const [refreshingProgress, setRefreshingProgress] = useState(false);

  useEffect(() => {
    setProgress(initialProgress);
  }, [initialProgress]);

  useEffect(() => {
    setIsRevealOpen(selfRevealOpen);
  }, [selfRevealOpen]);

  const isSelfDraw = drawModeUi === "self_draw";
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
    const ok = window.confirm(
      `เริ่มจับสลากสำหรับผู้ร่วมกิจกรรม ${eligibleExchangeCount} คนใช่ไหม?`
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
        text: isSelfDraw
          ? `จับสลากเรียบร้อยแล้ว (${res.data.participants_count} คน) — กดปุ่ม "เปิดชื่อให้ทุกคนดูผล" เมื่อพร้อมได้เลย`
          : `เริ่มจับสลากรอบที่ ${res.data.round} สำเร็จ (${res.data.participants_count} คน)!`,
      });
      setIsRevealOpen(false);
      router.refresh();
      await handleRefreshProgress();
    });
  };

  const handleToggleSelfReveal = (nextOpen: boolean) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await setSelfRevealOpenAction(eventId, nextOpen);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "ดำเนินการไม่สำเร็จ" });
        return;
      }
      setIsRevealOpen(nextOpen);
      setFeedback({
        type: "ok",
        text: nextOpen
          ? "เปิดให้ทุกคนกดดูชื่อที่จับได้แล้ว!"
          : "ปิดการดูชื่อชั่วคราวแล้ว",
      });
      router.refresh();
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
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-5 w-5" style={{ color: "var(--event-primary)" }} />
            การจับสลาก
          </CardTitle>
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
                <p className="text-xs text-gray-500">ผู้ร่วมจับของขวัญ</p>
                <p className="mt-1 text-xl font-extrabold text-gray-900">
                  {eligibleExchangeCount} คน
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-xs text-gray-500">ส่งของขวัญแล้ว</p>
                <p className="mt-1 text-xl font-extrabold text-gray-900">
                  {giftBroughtCount} / {eligibleExchangeCount}
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-xs text-gray-500">รออนุมัติ</p>
                <p
                  className={`mt-1 text-xl font-extrabold ${
                    pendingApprovalCount > 0 ? "text-amber-600" : "text-emerald-600"
                  }`}
                >
                  {pendingApprovalCount} คน
                </p>
              </div>
            </div>

            {pendingApprovalCount > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>มีคำขอรออนุมัติ {pendingApprovalCount} คน</span>
              </div>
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
                  เริ่มจับสลาก ({eligibleExchangeCount} คน)
                </Button>
                {!isSelfDraw && (
                  <Button variant="outline" size="lg" asChild className="w-full sm:w-auto">
                    <Link href={`/events/${eventId}/stage`}>
                      <Tv className="h-5 w-5" />
                      เปิดเวทีจับสลาก
                    </Link>
                  </Button>
                )}
              </div>
            ) : !isSelfDraw ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/events/${eventId}/stage`}>
                  <Tv className="h-4 w-4" />
                  เปิดเวทีจับสลาก
                </Link>
              </Button>
            ) : null}
          </div>
        ) : (
          /* Drawing / Completed Progress Tracker */
          <div className="space-y-4">
            {/* Self-Draw Host Reveal Gate */}
            {isSelfDraw && (
              <div
                className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                  isRevealOpen
                    ? "border-emerald-200 bg-emerald-50/70"
                    : "border-amber-200 bg-amber-50/80"
                }`}
              >
                <div className="flex items-center gap-2.5 text-sm font-bold">
                  {isRevealOpen ? (
                    <>
                      <LockOpen className="h-5 w-5 shrink-0 text-emerald-600" />
                      <span className="text-emerald-900">เปิดให้สมาชิกกดดูชื่อได้แล้ว</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-5 w-5 shrink-0 text-amber-700" />
                      <span className="text-amber-900">
                        จับคู่แล้ว — ยังปิดผลอยู่ (สมาชิกยังดูชื่อไม่ได้)
                      </span>
                    </>
                  )}
                </div>

                {isHost && !isSuspended && (
                  <Button
                    type="button"
                    size="sm"
                    variant={isRevealOpen ? "outline" : "default"}
                    disabled={isPending}
                    onClick={() => handleToggleSelfReveal(!isRevealOpen)}
                    className="shrink-0"
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isRevealOpen ? (
                      <Lock className="h-4 w-4" />
                    ) : (
                      <LockOpen className="h-4 w-4" />
                    )}
                    {isRevealOpen ? "ปิดการดูชื่อชั่วคราว" : "เปิดชื่อให้ทุกคนดูผล"}
                  </Button>
                )}
              </div>
            )}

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
              {!isSelfDraw && (
                <Button size="sm" asChild>
                  <Link href={`/events/${eventId}/stage`}>
                    <Tv className="h-3.5 w-3.5" />
                    เปิดเวทีจับสลาก
                  </Link>
                </Button>
              )}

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
