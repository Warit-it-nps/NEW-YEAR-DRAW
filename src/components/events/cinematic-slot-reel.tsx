"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import {
  ArrowRight,
  Dices,
  Hash,
  Heart,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { StageSoundEngine } from "@/lib/audio/stage-sound";
import type {
  DbEventMember,
  DrawMode,
  StageRevealResponse,
  ThemeConfig,
} from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ReelSlotItem {
  key: string;
  name: string;
  avatarUrl: string | null;
}

interface CinematicSlotReelProps {
  open: boolean;
  drawerLabel: string;
  drawerAvatarUrl: string | null;
  candidates: DbEventMember[];
  result: StageRevealResponse | null;
  drawMode: DrawMode;
  theme: ThemeConfig;
  soundEnabled: boolean;
  onToggleSound: () => void;
  soundEngine: StageSoundEngine;
  nextDrawerName: string | null;
  remainingCount: number;
  onRevealLanded: (result: StageRevealResponse) => void;
  onDrawNext: () => void;
  onClose: () => void;
}

const ITEM_HEIGHT = 88;
const LANDING_INDEX = 42;
const TOTAL_SLOTS = 46;

export function CinematicSlotReel({
  open,
  drawerLabel,
  drawerAvatarUrl,
  candidates,
  result,
  drawMode,
  theme,
  soundEnabled,
  onToggleSound,
  soundEngine,
  nextDrawerName,
  remainingCount,
  onRevealLanded,
  onDrawNext,
  onClose,
}: CinematicSlotReelProps) {
  const [phase, setPhase] = useState<"spinning" | "decelerating" | "spotlight">(
    "spinning"
  );
  const [translateY, setTranslateY] = useState(0);
  const [blurLevel, setBlurLevel] = useState<"high" | "medium" | "none">("high");
  const landedIdRef = useRef<string | null>(null);
  const onRevealLandedRef = useRef(onRevealLanded);
  onRevealLandedRef.current = onRevealLanded;

  // Pool of names for continuous fast spin (duplicated for seamless -50% loop)
  const fastLoopItems = useMemo<ReelSlotItem[]>(() => {
    const base =
      candidates.length > 0
        ? candidates.map((c) => ({
            key: c.id,
            name: c.display_name,
            avatarUrl: c.avatar_url,
          }))
        : [{ key: "placeholder", name: "...", avatarUrl: null }];

    const repeated: ReelSlotItem[] = [];
    while (repeated.length < 10) {
      for (const item of base) {
        repeated.push({ ...item, key: `${item.key}-${repeated.length}` });
      }
    }
    return [
      ...repeated,
      ...repeated.map((item, idx) => ({ ...item, key: `dup-${idx}-${item.key}` })),
    ];
  }, [candidates]);

  // Deterministic decelerating strip landing dead-center on result.target_display_name
  const landingStrip = useMemo<ReelSlotItem[]>(() => {
    if (!result) return [];
    const decoys = candidates.filter(
      (c) => c.id !== result.drawer_member_id && c.id !== result.target_member_id
    );
    const fallbackPool =
      decoys.length > 0
        ? decoys
        : candidates.length > 0
        ? candidates
        : [
            {
              id: result.target_member_id,
              display_name: result.target_display_name,
              avatar_url: result.target_avatar_url,
            },
          ];

    const items: ReelSlotItem[] = [];
    for (let i = 0; i < TOTAL_SLOTS; i++) {
      if (i === LANDING_INDEX) {
        items.push({
          key: `winner-${result.target_member_id}`,
          name: result.target_display_name,
          avatarUrl: result.target_avatar_url,
        });
      } else {
        const pick = fallbackPool[(i * 7 + 3) % fallbackPool.length];
        items.push({
          key: `slot-${i}-${pick.id}`,
          name: pick.display_name,
          avatarUrl: pick.avatar_url ?? null,
        });
      }
    }
    return items;
  }, [candidates, result]);

  // Reset to spinning whenever a new draw opens without result yet
  useEffect(() => {
    if (!open) {
      soundEngine.stopDrumroll();
      landedIdRef.current = null;
      return;
    }

    if (!result) {
      setPhase("spinning");
      setTranslateY(0);
      setBlurLevel("high");
      landedIdRef.current = null;
      soundEngine.startDrumroll(soundEnabled);
    }
  }, [open, result, soundEnabled, soundEngine]);

  // Trigger smooth deceleration & spotlight drop once result arrives
  useEffect(() => {
    if (!open || !result) return;
    const resultKey = `${result.draw_round}:${result.drawer_member_id}:${result.revealed_at}`;
    if (landedIdRef.current === resultKey) return;
    landedIdRef.current = resultKey;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reducedMotion) {
      setPhase("spotlight");
      setBlurLevel("none");
      setTranslateY(-(LANDING_INDEX - 1) * ITEM_HEIGHT);
      soundEngine.playCelebrationFanfare(soundEnabled);
      onRevealLandedRef.current(result);
      return;
    }

    // Start deceleration from top of landingStrip
    setPhase("decelerating");
    setTranslateY(0);
    setBlurLevel("high");

    const timers: ReturnType<typeof setTimeout>[] = [];

    // Double-rAF ensures browser paints translateY(0) before starting the 2.7s ease-out transition
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setTranslateY(-(LANDING_INDEX - 1) * ITEM_HEIGHT);
      });
    });

    // Motion blur fades out gradually as the reel slows down over 4.5s
    timers.push(setTimeout(() => setBlurLevel("medium"), 1500));
    timers.push(setTimeout(() => setBlurLevel("none"), 2800));

    // Mechanical decelerating slot-reel ticks synced to the 4.5s slowdown curve
    const tickScheduleMs = [
      300, 560, 860, 1200, 1580, 2000, 2460, 2960, 3500, 4050, 4420,
    ];
    tickScheduleMs.forEach((ms, idx) => {
      timers.push(
        setTimeout(() => {
          soundEngine.playReelTick(soundEnabled, idx);
        }, ms)
      );
    });

    // Exact landing moment: Drop spotlight beam + blast fanfare + fire confetti!
    timers.push(
      setTimeout(() => {
        setPhase("spotlight");
        soundEngine.playCelebrationFanfare(soundEnabled);
        onRevealLandedRef.current(result);

        const colors = [theme.primary, theme.secondary, "#FACC15", "#FFFFFF", "#34D399"];
        confetti({
          particleCount: 110,
          spread: 90,
          origin: { y: 0.56 },
          colors,
        });
        setTimeout(() => {
          confetti({
            particleCount: 60,
            angle: 60,
            spread: 65,
            origin: { x: 0.06, y: 0.62 },
            colors,
          });
          confetti({
            particleCount: 60,
            angle: 120,
            spread: 65,
            origin: { x: 0.94, y: 0.62 },
            colors,
          });
        }, 220);
      }, 4550)
    );

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      timers.forEach((t) => clearTimeout(t));
    };
  }, [open, result, soundEnabled, soundEngine, theme.primary, theme.secondary]);

  if (!open) return null;

  const isSpotlight = phase === "spotlight" && result !== null;
  const activeDrawerName = result?.drawer_display_name ?? drawerLabel;
  const activeDrawerAvatar = result?.drawer_avatar_url ?? drawerAvatarUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="เวทีสุ่มจับสลาก"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-black/80 p-4 backdrop-brightness-50 backdrop-blur-[2px] transition-opacity duration-300"
    >
      {/* Overhead Spotlight Beam Cone (fires down onto center slot on lock-in!) */}
      {isSpotlight && (
        <div
          aria-hidden="true"
          className="animate-spotlight-drop pointer-events-none fixed inset-0 overflow-hidden"
        >
          {/* Lamp source flare at top center */}
          <div
            className="absolute left-1/2 top-0 h-16 w-72 -translate-x-1/2 rounded-full blur-2xl"
            style={{
              background:
                "radial-gradient(circle, rgba(255,252,230,0.95) 0%, rgba(250,204,21,0.45) 55%, transparent 100%)",
            }}
          />
          {/* Main dramatic cone beam */}
          <div
            className="absolute inset-x-0 top-0 mx-auto h-[82vh] max-w-3xl"
            style={{
              clipPath: "polygon(38% 0%, 62% 0%, 96% 100%, 4% 100%)",
              background: `linear-gradient(180deg, rgba(255,250,220,0.44) 0%, rgba(250,204,21,0.22) 38%, ${theme.primary}22 72%, transparent 100%)`,
            }}
          />
          {/* Focused halo pool right behind center slot */}
          <div
            className="absolute left-1/2 top-1/2 h-80 w-[34rem] max-w-[95vw] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
            style={{
              background: `radial-gradient(circle, rgba(250,204,21,0.34) 0%, ${theme.primary}30 48%, transparent 75%)`,
            }}
          />
        </div>
      )}

      {/* Top Controls (Sound + Close once landed) */}
      <div className="fixed right-4 top-4 z-20 flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onToggleSound}
          className="border-white/25 bg-black/50 text-white hover:bg-black/70"
        >
          {soundEnabled ? (
            <Volume2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <VolumeX className="h-4 w-4 text-gray-400" />
          )}
        </Button>

        {isSpotlight && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClose}
            className="border-white/25 bg-black/50 text-white hover:bg-black/70"
          >
            <X className="h-4 w-4" />
            ปิด
          </Button>
        )}
      </div>

      {/* Main Theater Stage Container */}
      <div className="relative z-10 flex w-full max-w-xl flex-col items-center space-y-6 text-center text-white">
        {/* Drawer Header */}
        <div className="flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 backdrop-blur-md">
            <Avatar className="h-8 w-8 border border-white/60">
              <AvatarImage
                src={activeDrawerAvatar ?? undefined}
                alt={activeDrawerName}
              />
              <AvatarFallback className="text-xs text-gray-900">
                {activeDrawerName.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="text-base font-extrabold sm:text-lg">
              {activeDrawerName}
            </span>
            <ArrowRight className="h-4 w-4 text-yellow-300" />
            <span className="text-xs font-semibold text-yellow-200 sm:text-sm">
              {drawMode === "secret_santa" ? "ซื้อของขวัญให้" : "ได้ของขวัญของ"}
            </span>
          </div>
        </div>

        {/* VERTICAL CINEMATIC SLOT REEL WINDOW */}
        <div className="relative w-full max-w-md">
          {/* Side spotlight arrows pointing at center winning slot */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -left-3 top-1/2 z-20 -translate-y-1/2 text-2xl font-black transition-all duration-300 ${
              isSpotlight
                ? "scale-125 text-yellow-300 drop-shadow-[0_0_12px_rgba(250,204,21,0.9)]"
                : "text-white/40"
            }`}
          >
            ▶
          </div>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -right-3 top-1/2 z-20 -translate-y-1/2 text-2xl font-black transition-all duration-300 ${
              isSpotlight
                ? "scale-125 text-yellow-300 drop-shadow-[0_0_12px_rgba(250,204,21,0.9)]"
                : "text-white/40"
            }`}
          >
            ◀
          </div>

          <div
            className="relative overflow-hidden rounded-3xl border-2 border-white/20 bg-zinc-950/90 shadow-2xl"
            style={{ height: ITEM_HEIGHT * 3 }}
          >
            {/* Top & Bottom Theater Depth Vignettes */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-20 bg-gradient-to-b from-black via-black/75 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-t from-black via-black/75 to-transparent" />

            {/* Fixed Center Target Frame */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-2 z-10 rounded-2xl border-2 transition-all duration-500 ${
                isSpotlight
                  ? "animate-winner-glow border-yellow-300 bg-yellow-400/15"
                  : "border-white/35 bg-white/5"
              }`}
              style={{ top: ITEM_HEIGHT, height: ITEM_HEIGHT }}
            />

            {/* Reel Strip */}
            {phase === "spinning" ? (
              <div className="animate-reel-fast">
                {fastLoopItems.map((item) => (
                  <div
                    key={item.key}
                    style={{ height: ITEM_HEIGHT }}
                    className="flex items-center justify-center gap-3 px-6"
                  >
                    <Avatar className="h-11 w-11 border border-white/30">
                      <AvatarImage src={item.avatarUrl ?? undefined} alt={item.name} />
                      <AvatarFallback className="bg-white/20 text-white">
                        {item.name.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-3xl font-black tracking-tight text-white sm:text-4xl">
                      {item.name}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div
                style={{
                  transform: `translateY(${translateY}px)`,
                  transition:
                    phase === "decelerating"
                      ? "transform 4.5s cubic-bezier(0.08, 0.88, 0.16, 1), filter 0.6s ease-out"
                      : "filter 0.3s ease-out",
                  filter:
                    blurLevel === "high"
                      ? "blur(2.4px)"
                      : blurLevel === "medium"
                      ? "blur(1px)"
                      : "blur(0px)",
                  willChange: "transform, filter",
                }}
              >
                {landingStrip.map((item, idx) => {
                  const isWinnerRow = isSpotlight && idx === LANDING_INDEX;
                  return (
                    <div
                      key={item.key}
                      style={{ height: ITEM_HEIGHT }}
                      className={`flex items-center justify-center gap-3.5 px-6 transition-all duration-300 ${
                        isWinnerRow ? "scale-105" : isSpotlight ? "opacity-25" : ""
                      }`}
                    >
                      <Avatar
                        className={`h-12 w-12 border-2 transition-all ${
                          isWinnerRow
                            ? "scale-110 border-yellow-300 shadow-[0_0_20px_rgba(250,204,21,0.7)]"
                            : "border-white/30"
                        }`}
                      >
                        <AvatarImage src={item.avatarUrl ?? undefined} alt={item.name} />
                        <AvatarFallback className="bg-white/20 text-white">
                          {item.name.slice(0, 1).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span
                        className={`truncate font-black tracking-tight transition-all ${
                          isWinnerRow
                            ? "text-3xl text-yellow-200 drop-shadow-[0_0_18px_rgba(250,204,21,0.85)] sm:text-4xl"
                            : "text-2xl text-white/90 sm:text-3xl"
                        }`}
                      >
                        {item.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Info & Controls */}
        {isSpotlight && result ? (
          <div className="animate-pop-in flex flex-col items-center space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {result.assigned_gift_number && (
                <Badge
                  className="px-3.5 py-1 text-sm text-white shadow-md"
                  style={{ backgroundColor: theme.secondary }}
                >
                  <Hash className="h-3.5 w-3.5" />
                  หมายเลข #{result.assigned_gift_number}
                </Badge>
              )}
              {result.target_wish_note && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <Heart className="h-3.5 w-3.5 text-rose-300" />
                  {result.target_wish_note}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {remainingCount > 0 ? (
                <Button
                  type="button"
                  size="lg"
                  onClick={onDrawNext}
                  className="h-13 rounded-2xl bg-white px-7 text-base font-extrabold text-gray-900 shadow-xl hover:bg-yellow-50"
                >
                  {nextDrawerName ? (
                    <>
                      <Sparkles className="h-5 w-5" style={{ color: theme.primary }} />
                      คิวถัดไป: {nextDrawerName}
                    </>
                  ) : (
                    <>
                      <Dices className="h-5 w-5" style={{ color: theme.primary }} />
                      จับคนถัดไป (เหลือ {remainingCount} คน)
                    </>
                  )}
                </Button>
              ) : (
                <Badge className="bg-yellow-400 px-4 py-1.5 text-sm font-black text-gray-900">
                  🎊 จับสลากครบทุกคนแล้ว!
                </Badge>
              )}

              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={onClose}
                className="h-13 rounded-2xl border-white/30 bg-white/10 px-6 text-white hover:bg-white/20"
              >
                กลับหน้าเวที
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm font-bold tracking-wide text-yellow-200/90 animate-pulse">
            🥁 กำลังสุ่มรายชื่อ...
          </p>
        )}
      </div>
    </div>
  );
}
