"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { StageSoundEngine } from "@/lib/audio/stage-sound";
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
import { CinematicSlotReel } from "@/components/events/cinematic-slot-reel";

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
  const [activeReveal, setActiveReveal] = useState<StageRevealItem | null>(
    initialRevealedFeed[0] ?? null
  );

  // Cinematic Slot Reel Overlay state
  const [reelOpen, setReelOpen] = useState(false);
  const [reelBusy, setReelBusy] = useState(false);
  const [reelResult, setReelResult] = useState<StageRevealResponse | null>(null);
  const [reelDrawerInfo, setReelDrawerInfo] = useState<{
    name: string;
    avatarUrl: string | null;
  }>({ name: "", avatarUrl: null });

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const soundEngineRef = useRef<StageSoundEngine | null>(null);
  if (!soundEngineRef.current) {
    soundEngineRef.current = new StageSoundEngine();
  }

  useEffect(() => {
    setRevealedFeed(initialRevealedFeed);
  }, [initialRevealedFeed]);

  useEffect(() => {
    const handleFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handleFs);
    return () => {
      document.removeEventListener("fullscreenchange", handleFs);
      soundEngineRef.current?.dispose();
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

  // Relay Chain: A -> C means C is automatically the next drawer
  const chainNextDrawer = useMemo(() => {
    const latest = revealedFeed[0];
    if (!latest) return null;
    return waitingMembers.find((m) => m.id === latest.target_member_id) ?? null;
  }, [revealedFeed, waitingMembers]);

  useEffect(() => {
    if (selectedDrawerId && revealedDrawerIds.has(selectedDrawerId)) {
      setSelectedDrawerId(null);
    }
  }, [selectedDrawerId, revealedDrawerIds]);

  const manualDrawer = useMemo(
    () => waitingMembers.find((m) => m.id === selectedDrawerId) ?? null,
    [waitingMembers, selectedDrawerId]
  );

  const effectiveNextDrawer = manualDrawer ?? chainNextDrawer;

  const handleRevealLanded = useCallback(
    (revealed: StageRevealResponse) => {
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
      setReelBusy(false);
      router.refresh();
    },
    [router]
  );

  const handleDrawNext = useCallback(async () => {
    if (reelBusy || waitingMembers.length === 0 || isSuspended) return;

    setError(null);
    setReelBusy(true);
    setReelResult(null);
    setReelDrawerInfo({
      name: effectiveNextDrawer?.display_name ?? "สุ่มคิว...",
      avatarUrl: effectiveNextDrawer?.avatar_url ?? null,
    });
    setReelOpen(true);

    const minFastSpinMs = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 100
      : 1800;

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
        new Promise((resolve) => setTimeout(resolve, minFastSpinMs)),
      ]);

      setReelResult(revealed);
    } catch (err) {
      soundEngineRef.current?.stopDrumroll();
      setReelOpen(false);
      setReelBusy(false);
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการจับสลาก");
    }
  }, [effectiveNextDrawer, eventId, isSuspended, reelBusy, waitingMembers.length]);

  // Spacebar to draw next; Escape to close spotlight overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.code === "Escape" && reelOpen && !reelBusy) {
        setReelOpen(false);
        return;
      }

      if (
        e.code === "Space" &&
        eventStatus !== "open" &&
        !reelBusy &&
        waitingMembers.length > 0
      ) {
        e.preventDefault();
        void handleDrawNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [eventStatus, handleDrawNext, reelBusy, reelOpen, waitingMembers.length]);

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
      !window.confirm(`เริ่มจับสลากสำหรับผู้เข้าร่วม ${exchangeMembers.length} คนใช่ไหม?`)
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
      setActiveReveal(null);
      setRevealedFeed([]);
      router.refresh();
    });
  };

  const handleResetRound = () => {
    if (!window.confirm("ยืนยันรีเซ็ตการจับสลากรอบนี้ทั้งหมด?")) return;
    setError(null);
    startTransition(async () => {
      const res = await resetEventDrawAction(eventId);
      if (!res.ok) {
        setError(res.error ?? "ไม่สามารถรีเซ็ตได้");
        return;
      }
      setActiveReveal(null);
      setRevealedFeed([]);
      setReelOpen(false);
      router.refresh();
    });
  };

  const isHost = callerRole === "host";
  const allCompleted =
    eventStatus !== "open" && waitingMembers.length === 0 && revealedFeed.length > 0;

  // Next drawer preview shown inside spotlight footer after landing
  const spotlightNextName = useMemo(() => {
    if (!reelResult) return null;
    const stillWaiting = exchangeMembers.filter(
      (m) => !revealedDrawerIds.has(m.id) && m.id !== reelResult.drawer_member_id
    );
    const chainTarget = stillWaiting.find((m) => m.id === reelResult.target_member_id);
    return chainTarget?.display_name ?? null;
  }, [exchangeMembers, reelResult, revealedDrawerIds]);

  return (
    <div className="space-y-6">
      {/* Full-Screen Cinematic Slot Reel + Spotlight Overlay */}
      <CinematicSlotReel
        open={reelOpen}
        drawerLabel={reelDrawerInfo.name}
        drawerAvatarUrl={reelDrawerInfo.avatarUrl}
        candidates={exchangeMembers}
        result={reelResult}
        drawMode={drawMode}
        theme={theme}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((v) => !v)}
        soundEngine={soundEngineRef.current}
        nextDrawerName={spotlightNextName}
        remainingCount={reelResult ? reelResult.remaining_count : waitingMembers.length}
        onRevealLanded={handleRevealLanded}
        onDrawNext={() => void handleDrawNext()}
        onClose={() => setReelOpen(false)}
      />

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
              disabled={isPending || reelBusy}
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
            <h2 className="text-3xl font-black sm:text-4xl">
              ผู้ร่วมสนุก {exchangeMembers.length} คน
            </h2>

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
                  เปิดเวทีจับสลาก ({exchangeMembers.length} คน)
                </Button>
              ) : (
                <p className="text-sm font-semibold">รอผู้จัดงานเริ่มจับสลาก...</p>
              )}
              {exchangeMembers.length < 2 && (
                <p className="mt-3 text-xs opacity-90">(ต้องมีผู้เข้าร่วมอย่างน้อย 2 คน)</p>
              )}
            </div>
          </div>
        </Card>
      ) : (
        /* Active Stage Layout */
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <Card className="overflow-hidden border-0 shadow-2xl">
              <div
                className="flex min-h-[420px] flex-col items-center justify-center px-6 py-10 text-center text-white sm:px-10"
                style={{
                  background: `linear-gradient(145deg, ${theme.primary}, ${theme.secondary})`,
                }}
              >
                {activeReveal ? (
                  <div className="animate-pop-in w-full max-w-2xl space-y-6">
                    <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 text-sm font-bold backdrop-blur-xs">
                      <PartyPopper className="h-4 w-4" />
                      {allCompleted
                        ? "🎊 จับสลากครบทุกคนแล้ว!"
                        : `คู่ที่ ${revealedFeed.length} / ${exchangeMembers.length}`}
                    </div>

                    <div className="flex flex-col items-center justify-center gap-5 sm:flex-row">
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
                        <p className="mt-2 text-xs font-semibold opacity-85">ผู้จับ</p>
                        <p className="mt-0.5 text-2xl font-black sm:text-3xl">
                          {activeReveal.drawer_display_name}
                        </p>
                      </div>

                      <div className="flex flex-col items-center gap-1">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-gray-900 shadow-lg">
                          <ArrowRight className="h-6 w-6" style={{ color: theme.primary }} />
                        </div>
                      </div>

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
                        <p className="mt-2 text-xs font-bold text-gray-500">
                          {drawMode === "secret_santa"
                            ? "ซื้อของขวัญให้"
                            : "ได้ของขวัญของ"}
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
                            เบอร์ #{activeReveal.assigned_gift_number}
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

                    {waitingMembers.length > 0 && !isSuspended && (
                      <div className="space-y-2.5 pt-2">
                        {effectiveNextDrawer && (
                          <div className="inline-flex items-center gap-2 rounded-full bg-black/25 px-4 py-1.5 text-sm font-bold text-yellow-200 backdrop-blur-xs">
                            <span>👉 คิวถัดไป:</span>
                            <span className="text-white underline decoration-yellow-300 underline-offset-4">
                              {effectiveNextDrawer.display_name}
                            </span>
                          </div>
                        )}
                        <div>
                          <Button
                            type="button"
                            size="lg"
                            disabled={reelBusy}
                            onClick={() => void handleDrawNext()}
                            className="h-14 rounded-2xl bg-white px-8 text-lg font-extrabold text-gray-900 shadow-xl hover:bg-gray-50"
                          >
                            {effectiveNextDrawer ? (
                              <>
                                <Sparkles className="h-5 w-5" style={{ color: theme.primary }} />
                                จับสลากให้ &ldquo;{effectiveNextDrawer.display_name}&rdquo;
                              </>
                            ) : (
                              <>
                                <Dices className="h-5 w-5" style={{ color: theme.primary }} />
                                จับสลากคนถัดไป (เหลือ {waitingMembers.length} คน)
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="animate-gift-wiggle mx-auto flex h-32 w-32 items-center justify-center rounded-3xl border-4 border-white/40 bg-white/20 shadow-2xl">
                      <Gift className="h-16 w-16 text-white" />
                    </div>
                    <h2 className="text-3xl font-black sm:text-4xl">
                      {effectiveNextDrawer
                        ? `คิวแรก: ${effectiveNextDrawer.display_name}`
                        : "พร้อมจับสลากแล้ว!"}
                    </h2>
                    <Button
                      type="button"
                      size="lg"
                      disabled={waitingMembers.length === 0 || isSuspended || reelBusy}
                      onClick={() => void handleDrawNext()}
                      className="h-14 rounded-2xl bg-white px-8 text-lg font-extrabold text-gray-900 shadow-xl hover:bg-gray-50"
                    >
                      <Sparkles className="h-5 w-5" style={{ color: theme.primary }} />
                      {effectiveNextDrawer
                        ? `จับสลากให้ "${effectiveNextDrawer.display_name}"`
                        : "สุ่มจับสลากคนแรก"}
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
                      รอจับสลาก ({waitingMembers.length} คน)
                    </CardTitle>
                    {selectedDrawerId && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => setSelectedDrawerId(null)}
                      >
                        คิวอัตโนมัติ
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
                          disabled={reelBusy}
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

          {/* Right Live History Board */}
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
            <CardContent className="max-h-[540px] space-y-2.5 overflow-y-auto">
              {revealedFeed.length === 0 ? (
                <p className="py-10 text-center text-sm text-gray-400">
                  ยังไม่มีผลจับสลาก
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
