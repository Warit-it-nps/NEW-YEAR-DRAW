"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import {
  ArrowRight,
  CheckCircle2,
  Dices,
  Gift,
  Hash,
  Heart,
  Loader2,
  Maximize2,
  Minimize2,
  PartyPopper,
  Play,
  RotateCcw,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { resetEventDrawAction, startEventDrawAction } from "@/actions/draw";
import type {
  DbEventMember,
  DrawMode,
  EventRole,
  EventStatus,
  StageRevealItem,
  StageRevealResponse,
  ThemeConfig,
} from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RoomQrCode } from "@/components/events/room-qr-code";

interface LiveStageBoardProps {
  eventId: string;
  eventTitle: string;
  roomCode: string;
  isLocked: boolean;
  appUrl: string;
  eventStatus: EventStatus;
  drawMode: DrawMode;
  currentRound: number;
  isSuspended: boolean;
  callerRole: EventRole;
  budgetText: string | null;
  logoUrl: string | null;
  theme: ThemeConfig;
  exchangeMembers: DbEventMember[];
  initialRevealedFeed: StageRevealItem[];
}

export function LiveStageBoard({
  eventId,
  eventTitle,
  roomCode,
  isLocked,
  appUrl,
  eventStatus,
  drawMode,
  currentRound,
  isSuspended,
  callerRole,
  budgetText,
  logoUrl,
  theme,
  exchangeMembers,
  initialRevealedFeed,
}: LiveStageBoardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [revealedFeed, setRevealedFeed] = useState<StageRevealItem[]>(initialRevealedFeed);
  const [selectedDrawerId, setSelectedDrawerId] = useState<string | null>(null);
  const [stagePhase, setStagePhase] = useState<"idle" | "rolling" | "revealed">(
    initialRevealedFeed.length > 0 ? "revealed" : "idle"
  );
  const [activeReveal, setActiveReveal] = useState<StageRevealItem | null>(
    initialRevealedFeed[0] ?? null
  );
  const [rollingDrawerName, setRollingDrawerName] = useState<string>("");
  const [rollingTargetName, setRollingTargetName] = useState<string>("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const rollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setRevealedFeed(initialRevealedFeed);
  }, [initialRevealedFeed]);

  useEffect(() => {
    const handleFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handleFs);
    return () => {
      document.removeEventListener("fullscreenchange", handleFs);
      if (rollIntervalRef.current) clearInterval(rollIntervalRef.current);
    };
  }, []);

  const revealedDrawerIds = useMemo(
    () => new Set(revealedFeed.map((item) => item.drawer_member_id)),
    [revealedFeed]
  );

  const waitingMembers = useMemo(
    () => exchangeMembers.filter((m) => !revealedDrawerIds.has(m.id)),
    [exchangeMembers, revealedDrawerIds]
  );

  // Relay Chain: A -> C means C is automatically the next drawer!
  const chainNextDrawer = useMemo(() => {
    const latest = revealedFeed[0];
    if (!latest) return null;
    return waitingMembers.find((m) => m.id === latest.target_member_id) ?? null;
  }, [revealedFeed, waitingMembers]);

  // Clear manual override if they were already drawn
  useEffect(() => {
    if (selectedDrawerId && revealedDrawerIds.has(selectedDrawerId)) {
      setSelectedDrawerId(null);
    }
  }, [selectedDrawerId, revealedDrawerIds]);

  const manualDrawer = useMemo(
    () => waitingMembers.find((m) => m.id === selectedDrawerId) ?? null,
    [waitingMembers, selectedDrawerId]
  );

  // Active drawer is manual override if chosen, otherwise Relay Chain next drawer (C after A -> C)
  const effectiveNextDrawer = manualDrawer ?? chainNextDrawer;

  const getAudioCtx = useCallback(() => {
    if (!soundEnabled || typeof window === "undefined") return null;
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current?.state === "suspended") {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, [soundEnabled]);

  const playTick = useCallback(
    (step: number) => {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = 340 + (step % 8) * 45;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.065);
    },
    [getAudioCtx]
  );

  const playFanfare = useCallback(() => {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.09;
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.44);
    });
  }, [getAudioCtx]);

  const fireBigScreenConfetti = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = [theme.primary, theme.secondary, "#FACC15", "#FFFFFF", "#34D399"];
    confetti({ particleCount: 100, spread: 85, origin: { y: 0.58 }, colors });
    setTimeout(() => {
      confetti({ particleCount: 55, angle: 60, spread: 60, origin: { x: 0.05, y: 0.65 }, colors });
      confetti({ particleCount: 55, angle: 120, spread: 60, origin: { x: 0.95, y: 0.65 }, colors });
    }, 240);
  }, [theme.primary, theme.secondary]);

  const handleDrawNext = useCallback(async () => {
    if (stagePhase === "rolling" || waitingMembers.length === 0 || isSuspended) return;

    setError(null);
    setStagePhase("rolling");

    const allNames = exchangeMembers.map((m) => m.display_name);
    const waitingNames = waitingMembers.map((m) => m.display_name);
    const lockedDrawerName = effectiveNextDrawer?.display_name ?? null;
    const candidateTargetNames = allNames.filter((n) => n !== lockedDrawerName);

    let tick = 0;
    setRollingDrawerName(lockedDrawerName ?? waitingNames[0] ?? "กำลังสุ่ม...");
    setRollingTargetName(candidateTargetNames[0] ?? allNames[0] ?? "กำลังสุ่ม...");

    rollIntervalRef.current = setInterval(() => {
      tick += 1;
      if (!lockedDrawerName && waitingNames.length > 0) {
        setRollingDrawerName(waitingNames[tick % waitingNames.length]);
      }
      const pool = candidateTargetNames.length > 0 ? candidateTargetNames : allNames;
      if (pool.length > 0) {
        setRollingTargetName(pool[(tick * 3 + 1) % pool.length]);
      }
      playTick(tick);
    }, 95);

    const suspenseMs = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 300
      : 2600;

    try {
      const [revealed] = await Promise.all([
        fetch(`/api/events/${eventId}/draw/stage-reveal`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            drawerMemberId: effectiveNextDrawer?.id ?? null,
          }),
        }).then(async (res) => {
          const json = (await res.json()) as {
            result?: StageRevealResponse;
            error?: string;
          };
          if (!res.ok || !json.result) {
            throw new Error(json.error ?? "ไม่สามารถจับสลากได้");
          }
          return json.result;
        }),
        new Promise((resolve) => setTimeout(resolve, suspenseMs)),
      ]);

      if (rollIntervalRef.current) clearInterval(rollIntervalRef.current);

      const newItem: StageRevealItem = {
        drawer_member_id: revealed.drawer_member_id,
        drawer_display_name: revealed.drawer_display_name,
        drawer_avatar_url: revealed.drawer_avatar_url,
        target_member_id: revealed.target_member_id,
        target_display_name: revealed.target_display_name,
        target_avatar_url: revealed.target_avatar_url,
        target_wish_note: revealed.target_wish_note,
        assigned_gift_number: revealed.assigned_gift_number,
        revealed_at: revealed.revealed_at,
      };

      setActiveReveal(newItem);
      setRevealedFeed((prev) => [
        newItem,
        ...prev.filter((p) => p.drawer_member_id !== newItem.drawer_member_id),
      ]);
      setSelectedDrawerId(null);
      setStagePhase("revealed");
      playFanfare();
      fireBigScreenConfetti();
      router.refresh();
    } catch (err) {
      if (rollIntervalRef.current) clearInterval(rollIntervalRef.current);
      setStagePhase(activeReveal ? "revealed" : "idle");
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการจับสลาก");
    }
  }, [
    activeReveal,
    eventId,
    exchangeMembers,
    fireBigScreenConfetti,
    isSuspended,
    playFanfare,
    playTick,
    router,
    effectiveNextDrawer,
    stagePhase,
    waitingMembers,
  ]);

  // Keyboard shortcut: Spacebar to draw next on Projector / Laptop!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        eventStatus !== "open" &&
        stagePhase !== "rolling" &&
        waitingMembers.length > 0 &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        void handleDrawNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [eventStatus, handleDrawNext, stagePhase, waitingMembers.length]);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore on unsupported mobile browsers
    }
  };

  const handleStartRound = () => {
    if (
      !window.confirm(
        `พร้อมเปิดเวทีจับสลากสำหรับผู้เข้าร่วม ${exchangeMembers.length} คนใช่ไหม?\nระบบจะล็อกห้องและสุ่มจับคู่ Derangement 100% ล่วงหน้า เพื่อเริ่มเปิดทีละคนบนหน้าจอนี้`
      )
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await startEventDrawAction(eventId);
      if (!res.ok) {
        setError(res.error ?? "ไม่สามารถเริ่มการจับสลากได้");
        return;
      }
      setStagePhase("idle");
      setActiveReveal(null);
      setRevealedFeed([]);
      router.refresh();
    });
  };

  const handleResetRound = () => {
    if (
      !window.confirm(
        "⚠️ ยืนยันรีเซ็ตการจับสลากรอบนี้ทั้งหมด เพื่อเริ่มจับใหม่ตั้งแต่คนแรก?"
      )
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await resetEventDrawAction(eventId);
      if (!res.ok) {
        setError(res.error ?? "ไม่สามารถรีเซ็ตได้");
        return;
      }
      setStagePhase("idle");
      setActiveReveal(null);
      setRevealedFeed([]);
      router.refresh();
    });
  };

  const isHost = callerRole === "host";
  const allCompleted = eventStatus !== "open" && waitingMembers.length === 0 && revealedFeed.length > 0;

  return (
    <div className="space-y-6">
      {/* Top Stage Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white/95 px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={eventTitle}
              className="h-11 w-11 shrink-0 rounded-xl border border-gray-200 object-cover"
            />
          ) : (
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: theme.primary }}
            >
              <Gift className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-extrabold text-gray-900 sm:text-xl">
                {eventTitle}
              </h1>
              <Badge style={{ backgroundColor: theme.primary, color: "#fff" }}>
                Live Stage • จับทีละคน
              </Badge>
              {currentRound > 0 && (
                <Badge variant="secondary">รอบที่ {currentRound}</Badge>
              )}
            </div>
            <p className="text-xs text-gray-500">
              ผู้ร่วมจับของขวัญ {exchangeMembers.length} คน
              {eventStatus !== "open"
                ? ` • จับแล้ว ${revealedFeed.length} / ${exchangeMembers.length} คน`
                : ""}
              {budgetText ? ` • งบ ${budgetText}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? "ปิดเสียงเอฟเฟกต์" : "เปิดเสียงเอฟเฟกต์"}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <VolumeX className="h-4 w-4 text-gray-400" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? "เปิดเสียง" : "ปิดเสียง"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleToggleFullscreen}
            title="ขยายเต็มจอ (เหมาะสำหรับต่อทีวี / โปรเจกเตอร์)"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? "ย่อจอ" : "เต็มจอ TV"}</span>
          </Button>

          {isHost && eventStatus !== "open" && !isSuspended && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-red-600 hover:bg-red-50"
              disabled={isPending || stagePhase === "rolling"}
              onClick={handleResetRound}
            >
              <RotateCcw className="h-4 w-4" />
              รีเซ็ต
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm font-semibold text-red-700"
        >
          {error}
        </div>
      )}

      {/* Pre-Draw Stage Lobby */}
      {eventStatus === "open" ? (
        <Card className="overflow-hidden border-0 shadow-xl">
          <div
            className="px-6 py-10 text-center text-white sm:py-14"
            style={{
              background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
            }}
          >
            <Badge className="mb-3 bg-white/20 px-3 py-1 text-white backdrop-blur-xs">
              พร้อมเปิดเวทีจับสลาก
            </Badge>
            <h2 className="text-3xl font-black sm:text-4xl">
              ผู้ร่วมสนุกพร้อมแล้ว {exchangeMembers.length} คน!
            </h2>
            <p className="mt-2 text-sm opacity-95">
              ให้เพื่อนสแกน QR Code เข้าห้องได้เลย — รายชื่อจะเด้งขึ้นหน้าจออัตโนมัติ!
            </p>

            {!isLocked && (
              <div className="mt-6 flex justify-center">
                <RoomQrCode
                  roomCode={roomCode}
                  eventTitle={eventTitle}
                  appUrl={appUrl}
                  size={196}
                  variant="stage"
                />
              </div>
            )}

            {/* Live Participants Avatar Cloud */}
            <div className="mx-auto mt-7 flex max-w-3xl flex-wrap justify-center gap-2.5">
              {exchangeMembers.map((m) => (
                <div
                  key={m.id}
                  className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3.5 py-1.5 text-sm font-bold text-white backdrop-blur-xs"
                >
                  <Avatar className="h-6 w-6 border border-white/60">
                    <AvatarImage src={m.avatar_url ?? undefined} alt={m.display_name} />
                    <AvatarFallback className="text-[10px]">
                      {m.display_name.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {m.display_name}
                </div>
              ))}
            </div>

            <div className="mt-8">
              {isHost ? (
                <Button
                  type="button"
                  size="lg"
                  disabled={isPending || isSuspended || exchangeMembers.length < 2}
                  onClick={handleStartRound}
                  className="h-14 rounded-2xl bg-white px-8 text-lg font-extrabold text-gray-900 shadow-xl hover:bg-gray-50"
                >
                  {isPending ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Play className="h-5 w-5" style={{ color: theme.primary }} />
                  )}
                  เปิดเวทีจับสลากทันที ({exchangeMembers.length} คน)
                </Button>
              ) : (
                <p className="text-sm font-semibold">
                  รอ Host กดเปิดวงจับสลาก...
                </p>
              )}
              {exchangeMembers.length < 2 && (
                <p className="mt-3 text-xs opacity-90">
                  (ต้องมีผู้ร่วมจับของขวัญอย่างน้อย 2 คนจึงจะเริ่มได้)
                </p>
              )}
            </div>
          </div>
        </Card>
      ) : (
        /* Active Live Stage Layout */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Main Big Stage (8 cols) */}
          <div className="space-y-5 lg:col-span-8">
            <Card className="overflow-hidden border-0 shadow-2xl">
              <div
                className="flex min-h-[420px] flex-col items-center justify-center px-6 py-10 text-center text-white sm:px-10"
                style={{
                  background: `linear-gradient(145deg, ${theme.primary}, ${theme.secondary})`,
                }}
              >
                {/* ROLLING ANIMATION */}
                {stagePhase === "rolling" ? (
                  <div className="w-full max-w-xl space-y-6">
                    <Badge className="bg-white/25 px-4 py-1 text-sm text-white backdrop-blur-xs">
                      🥁 กำลังสุ่มจับสลาก...
                    </Badge>

                    <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
                      <div className="w-full flex-1 rounded-2xl border-2 border-white/40 bg-white/15 px-4 py-5 backdrop-blur-sm">
                        <p className="text-xs font-semibold uppercase tracking-wider opacity-80">
                          ผู้จับสลาก
                        </p>
                        <p className="mt-1 truncate text-2xl font-black sm:text-3xl">
                          {rollingDrawerName}
                        </p>
                      </div>

                      <div className="animate-gift-shake flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/25 shadow-lg">
                        <Gift className="h-9 w-9 text-white" />
                      </div>

                      <div className="w-full flex-1 rounded-2xl border-2 border-yellow-200/70 bg-white/25 px-4 py-5 shadow-lg backdrop-blur-sm">
                        <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
                          จับได้ของขวัญของ...
                        </p>
                        <p className="mt-1 truncate text-2xl font-black text-yellow-100 sm:text-3xl">
                          {rollingTargetName}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : stagePhase === "revealed" && activeReveal ? (
                  /* GRAND REVEAL RESULT */
                  <div className="animate-pop-in w-full max-w-2xl space-y-6">
                    <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 text-sm font-bold backdrop-blur-xs">
                      <PartyPopper className="h-4 w-4" />
                      {allCompleted
                        ? "🎊 จับสลากครบทุกคนแล้ว! สวัสดีปีใหม่!"
                        : `คู่ที่ ${revealedFeed.length} จาก ${exchangeMembers.length}`}
                    </div>

                    <div className="flex flex-col items-center justify-center gap-5 sm:flex-row">
                      {/* Drawer */}
                      <div className="flex w-full flex-1 flex-col items-center rounded-3xl bg-white/15 p-5 backdrop-blur-sm">
                        <Avatar className="h-20 w-20 border-4 border-white/80 shadow-lg">
                          <AvatarImage
                            src={activeReveal.drawer_avatar_url ?? undefined}
                            alt={activeReveal.drawer_display_name}
                          />
                          <AvatarFallback className="text-2xl">
                            {activeReveal.drawer_display_name.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <p className="mt-2 text-xs font-semibold uppercase tracking-wider opacity-85">
                          ผู้จับสลาก
                        </p>
                        <p className="mt-0.5 text-2xl font-black sm:text-3xl">
                          {activeReveal.drawer_display_name}
                        </p>
                      </div>

                      <div className="flex flex-col items-center gap-1">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-gray-900 shadow-lg">
                          <ArrowRight className="h-6 w-6" style={{ color: theme.primary }} />
                        </div>
                        <span className="text-xs font-bold opacity-90">ได้ของ</span>
                      </div>

                      {/* Target */}
                      <div className="flex w-full flex-1 flex-col items-center rounded-3xl border-4 border-yellow-200/80 bg-white p-5 text-gray-900 shadow-2xl">
                        <Avatar className="h-20 w-20 border-4 border-[var(--event-primary)]/30 shadow-md">
                          <AvatarImage
                            src={activeReveal.target_avatar_url ?? undefined}
                            alt={activeReveal.target_display_name}
                          />
                          <AvatarFallback className="text-2xl">
                            {activeReveal.target_display_name.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <p className="mt-2 text-xs font-bold uppercase tracking-wider text-gray-500">
                          {drawMode === "secret_santa"
                            ? "ซื้อของขวัญให้"
                            : "จับได้ของขวัญของ"}
                        </p>
                        <p
                          className="mt-0.5 text-3xl font-black sm:text-4xl"
                          style={{ color: theme.primary }}
                        >
                          {activeReveal.target_display_name}
                        </p>
                        {activeReveal.assigned_gift_number && (
                          <Badge
                            className="mt-2 text-white"
                            style={{ backgroundColor: theme.secondary }}
                          >
                            <Hash className="h-3 w-3" />
                            เบอร์ของขวัญ #{activeReveal.assigned_gift_number}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {activeReveal.target_wish_note && (
                      <div className="mx-auto max-w-lg rounded-2xl bg-black/20 px-4 py-3 text-sm backdrop-blur-xs">
                        <span className="inline-flex items-center gap-1 font-bold text-yellow-200">
                          <Heart className="h-3.5 w-3.5" /> คำใบ้:
                        </span>{" "}
                        {activeReveal.target_wish_note}
                      </div>
                    )}

                    {/* Next Action Button (Relay Chain A -> C -> D -> ... -> A) */}
                    {waitingMembers.length > 0 && !isSuspended && (
                      <div className="space-y-2.5 pt-2">
                        {effectiveNextDrawer && (
                          <div className="inline-flex items-center gap-2 rounded-full bg-black/25 px-4 py-1.5 text-sm font-bold text-yellow-200 backdrop-blur-xs">
                            <span>👉 คิวคนจับถัดไป:</span>
                            <span className="text-white underline decoration-yellow-300 underline-offset-4">
                              {effectiveNextDrawer.display_name}
                            </span>
                          </div>
                        )}
                        <div>
                          <Button
                            type="button"
                            size="lg"
                            onClick={handleDrawNext}
                            className="h-14 rounded-2xl bg-white px-8 text-lg font-extrabold text-gray-900 shadow-xl hover:bg-gray-50"
                          >
                            {effectiveNextDrawer ? (
                              <>
                                <Sparkles className="h-5 w-5" style={{ color: theme.primary }} />
                                จับสลากให้ &ldquo;{effectiveNextDrawer.display_name}&rdquo; ต่อเลย!
                              </>
                            ) : (
                              <>
                                <Dices className="h-5 w-5" style={{ color: theme.primary }} />
                                สุ่มจับสลากคนถัดไป (เหลือ {waitingMembers.length} คน)
                              </>
                            )}
                          </Button>
                        </div>
                        <p className="text-xs opacity-85">
                          วนคิวอัตโนมัติตามคนที่ถูกจับได้ (A → C → D → ... → A) • กด{" "}
                          <kbd className="rounded bg-black/25 px-1.5 py-0.5 font-mono">Spacebar</kbd>{" "}
                          เพื่อจับต่อได้ทันที
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  /* IDLE READY FOR FIRST DRAW */
                  <div className="space-y-6">
                    <div className="animate-gift-wiggle mx-auto flex h-32 w-32 items-center justify-center rounded-3xl border-4 border-white/40 bg-white/20 shadow-2xl">
                      <Gift className="h-16 w-16 text-white" />
                    </div>
                    <div>
                      <h2 className="text-3xl font-black sm:text-4xl">
                        {effectiveNextDrawer
                          ? `คิวเปิดวง: ${effectiveNextDrawer.display_name}`
                          : "พร้อมจับสลากคนแรกแล้ว!"}
                      </h2>
                      <p className="mt-2 text-sm opacity-90">
                        เลือกคนเริ่มเปิดวงด้านล่าง หรือกดสุ่มคนแรก แล้วระบบจะวนต่อคิว (A → C → D → ...) อัตโนมัติ!
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="lg"
                      disabled={waitingMembers.length === 0 || isSuspended}
                      onClick={handleDrawNext}
                      className="h-14 rounded-2xl bg-white px-8 text-lg font-extrabold text-gray-900 shadow-xl hover:bg-gray-50"
                    >
                      <Sparkles className="h-5 w-5" style={{ color: theme.primary }} />
                      {effectiveNextDrawer
                        ? `เริ่มจับสลากให้ "${effectiveNextDrawer.display_name}" เลย!`
                        : "🎲 สุ่มคนเปิดวงคนแรก!"}
                    </Button>
                  </div>
                )}
              </div>
            </Card>

            {/* Waiting Queue Selector */}
            {waitingMembers.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <Users className="h-4 w-4" style={{ color: theme.primary }} />
                      รอจับสลาก ({waitingMembers.length} คน) — ระบบวนคิวอัตโนมัติ (หรือคลิกชื่อเพื่อเปลี่ยนคิว)
                    </CardTitle>
                    {selectedDrawerId && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => setSelectedDrawerId(null)}
                      >
                        กลับไปคิววนอัตโนมัติ
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {waitingMembers.map((m) => {
                      const isNext = effectiveNextDrawer?.id === m.id;
                      const isChain = chainNextDrawer?.id === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={stagePhase === "rolling"}
                          onClick={() =>
                            setSelectedDrawerId((prev) => (prev === m.id ? null : m.id))
                          }
                          className={`inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-3 py-1.5 text-sm font-bold transition-all ${
                            isNext
                              ? "border-[var(--event-primary)] bg-[var(--event-primary)] text-white shadow-sm"
                              : "border-gray-200 bg-white text-gray-800 hover:border-gray-300"
                          }`}
                        >
                          <Avatar className="h-6 w-6">
                            <AvatarImage src={m.avatar_url ?? undefined} alt={m.display_name} />
                            <AvatarFallback className="text-[10px]">
                              {m.display_name.slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          {m.display_name}
                          {isChain && (
                            <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-extrabold">
                              คิวถัดไป
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Live History Board (4 cols) */}
          <Card className="h-fit lg:col-span-4">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ผลที่จับไปแล้ว
                </span>
                <Badge variant="secondary">
                  {revealedFeed.length} / {exchangeMembers.length}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 max-h-[540px] overflow-y-auto">
              {revealedFeed.length === 0 ? (
                <p className="py-10 text-center text-sm text-gray-400">
                  ยังไม่ได้เปิดผลคู่แรก
                </p>
              ) : (
                revealedFeed.map((item, idx) => {
                  const orderNumber = revealedFeed.length - idx;
                  const isNewest = idx === 0;
                  return (
                    <div
                      key={item.drawer_member_id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-sm ${
                        isNewest
                          ? "border-[var(--event-primary)]/40 bg-rose-50/60 shadow-2xs"
                          : "border-gray-200/80 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-600">
                          {orderNumber}
                        </span>
                        <span className="truncate font-bold text-gray-900">
                          {item.drawer_display_name}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <span
                          className="truncate font-extrabold"
                          style={{ color: theme.primary }}
                        >
                          {item.target_display_name}
                        </span>
                      </div>
                      {item.assigned_gift_number && (
                        <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                          #{item.assigned_gift_number}
                        </Badge>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
