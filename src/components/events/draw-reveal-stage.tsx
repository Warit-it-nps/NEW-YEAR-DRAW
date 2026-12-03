"use client";

import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import {
  Eye,
  EyeOff,
  Gift,
  Hash,
  Heart,
  PartyPopper,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { DrawMode, DrawRevealResult, ThemeConfig } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface DrawRevealStageProps {
  eventId: string;
  eventTitle: string;
  drawMode: DrawMode;
  drawRound: number;
  budgetText: string | null;
  myDisplayName: string;
  myBroughtGiftNumber: number | null;
  theme: ThemeConfig;
  initialRevealedResult: DrawRevealResult | null;
}

const DRUMROLL_MESSAGES = [
  "กำลังเขย่ากล่องของขวัญ...",
  "กำลังสุ่มจับคู่แบบไม่ซ้ำตัวเอง...",
  "เตรียมลุ้นผลของคุณ...",
];

export function DrawRevealStage({
  eventId,
  eventTitle,
  drawMode,
  drawRound,
  budgetText,
  myDisplayName,
  myBroughtGiftNumber,
  theme,
  initialRevealedResult,
}: DrawRevealStageProps) {
  const [stage, setStage] = useState<"ready" | "revealing" | "revealed">(
    initialRevealedResult ? "revealed" : "ready"
  );
  const [result, setResult] = useState<DrawRevealResult | null>(initialRevealedResult);
  // Returning users start behind Privacy Shield so friends next to them don't accidentally see
  const [privacyHidden, setPrivacyHidden] = useState<boolean>(
    Boolean(initialRevealedResult)
  );
  const [drumrollIdx, setDrumrollIdx] = useState(0);
  const [rollingNumber, setRollingNumber] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const fireCelebrationConfetti = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = [theme.primary, theme.secondary, "#FACC15", "#FFFFFF"];

    confetti({
      particleCount: 75,
      spread: 70,
      origin: { y: 0.62 },
      colors,
    });
    setTimeout(() => {
      confetti({
        particleCount: 45,
        angle: 60,
        spread: 55,
        origin: { x: 0.1, y: 0.68 },
        colors,
      });
      confetti({
        particleCount: 45,
        angle: 120,
        spread: 55,
        origin: { x: 0.9, y: 0.68 },
        colors,
      });
    }, 260);
  };

  const handleRevealClick = async () => {
    if (stage === "revealing") return;
    setError(null);
    setStage("revealing");
    setDrumrollIdx(0);

    // Start lively rolling animation
    let tick = 0;
    timerRef.current = setInterval(() => {
      tick += 1;
      setRollingNumber((prev) => ((prev + 3) % 99) + 1);
      if (tick % 6 === 0) {
        setDrumrollIdx((prev) => Math.min(prev + 1, DRUMROLL_MESSAGES.length - 1));
      }
    }, 110);

    const minSuspenseMs = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 300
      : 2100;

    try {
      const [apiResponse] = await Promise.all([
        fetch(`/api/events/${eventId}/draw/reveal`, {
          method: "POST",
        }).then(async (res) => {
          const json = (await res.json()) as {
            result?: DrawRevealResult;
            error?: string;
          };
          if (!res.ok || !json.result) {
            throw new Error(json.error ?? "ไม่สามารถเปิดผลจับสลากได้");
          }
          return json.result;
        }),
        new Promise((resolve) => setTimeout(resolve, minSuspenseMs)),
      ]);

      if (timerRef.current) clearInterval(timerRef.current);
      setResult(apiResponse);
      setPrivacyHidden(false);
      setStage("revealed");
      fireCelebrationConfetti();
    } catch (err) {
      if (timerRef.current) clearInterval(timerRef.current);
      setStage("ready");
      setError(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาด กรุณาลองกดใหม่อีกครั้ง"
      );
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {/* Stage 1: Ready to Draw */}
      {stage === "ready" && (
        <Card className="overflow-hidden border-0 shadow-xl">
          <div
            className="px-6 py-10 text-center text-white sm:py-14"
            style={{
              background: `linear-gradient(145deg, ${theme.primary}, ${theme.secondary})`,
            }}
          >
            <Badge className="mb-4 bg-white/20 px-3 py-1 text-white backdrop-blur-xs">
              รอบที่ {drawRound} •{" "}
              {drawMode === "secret_santa" ? "Secret Santa" : "จับเบอร์ของขวัญ"}
            </Badge>

            <h2 className="text-2xl font-extrabold sm:text-3xl">{eventTitle}</h2>
            <p className="mt-1.5 text-sm opacity-95">
              ถึงคิวของคุณแล้ว, <strong>{myDisplayName}</strong>!
            </p>

            {/* Animated Gift Box */}
            <div className="my-8 flex justify-center">
              <button
                type="button"
                onClick={handleRevealClick}
                aria-label="แตะกล่องของขวัญเพื่อเปิดผลจับสลาก"
                className="animate-gift-wiggle group relative flex h-36 w-36 cursor-pointer items-center justify-center rounded-3xl border-4 border-white/40 bg-white/20 shadow-2xl backdrop-blur-sm transition-transform hover:scale-105 active:scale-95"
              >
                <Gift className="h-20 w-20 text-white drop-shadow-md" />
                <Sparkles className="absolute -right-3 -top-3 h-8 w-8 text-yellow-200" />
              </button>
            </div>

            {drawMode === "gift_number" && myBroughtGiftNumber && (
              <p className="mb-5 text-xs font-semibold text-white/95">
                หมายเลขของขวัญที่คุณนำมา: <span className="rounded-md bg-black/20 px-2 py-0.5 font-mono">#{myBroughtGiftNumber}</span>{" "}
                (การันตีจับไม่ได้เบอร์ตัวเอง)
              </p>
            )}

            <Button
              type="button"
              size="lg"
              onClick={handleRevealClick}
              className="h-14 w-full max-w-xs rounded-2xl bg-white text-base font-extrabold text-gray-900 shadow-lg hover:bg-gray-50"
            >
              <Sparkles className="h-5 w-5" style={{ color: theme.primary }} />
              แตะเพื่อจับสลากและเปิดผล!
            </Button>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-xs opacity-90">
              <ShieldCheck className="h-4 w-4" />
              ผลลัพธ์ปลอดภัยด้วย Row Lock และมองเห็นได้เฉพาะบัญชีของคุณเท่านั้น
            </p>
          </div>
        </Card>
      )}

      {/* Stage 2: Suspense / Drumroll Animation */}
      {stage === "revealing" && (
        <Card className="overflow-hidden border-0 shadow-xl">
          <div
            className="flex min-h-[380px] flex-col items-center justify-center px-6 py-12 text-center text-white"
            style={{
              background: `linear-gradient(145deg, ${theme.primary}, ${theme.secondary})`,
            }}
          >
            <div className="animate-gift-shake mb-6 flex h-36 w-36 items-center justify-center rounded-3xl border-4 border-white/50 bg-white/25 shadow-2xl">
              {drawMode === "gift_number" ? (
                <span className="font-mono text-5xl font-black tracking-tight text-white drop-shadow">
                  #{String(rollingNumber).padStart(2, "0")}
                </span>
              ) : (
                <Gift className="h-20 w-20 text-white" />
              )}
            </div>

            <p className="text-xl font-extrabold tracking-tight sm:text-2xl">
              {DRUMROLL_MESSAGES[drumrollIdx]}
            </p>
            <p className="mt-2 text-xs opacity-90">
              กรุณารอสักครู่ อย่าปิดหน้าต่างนี้
            </p>
          </div>
        </Card>
      )}

      {/* Stage 3: Revealed Result */}
      {stage === "revealed" && result && (
        <Card className="animate-pop-in overflow-hidden border-0 shadow-xl">
          <div
            className="px-6 py-6 text-center text-white"
            style={{
              background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
            }}
          >
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1 text-xs font-bold backdrop-blur-xs">
              <PartyPopper className="h-3.5 w-3.5" />
              ผลการจับสลากของคุณ (รอบที่ {result.draw_round})
            </div>
            <h2 className="mt-2 text-xl font-extrabold">{eventTitle}</h2>
          </div>

          <CardContent className="p-6 text-center sm:p-8">
            {privacyHidden ? (
              <div className="space-y-4 py-6">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-100 text-gray-500">
                  <EyeOff className="h-8 w-8" />
                </div>
                <div>
                  <p className="text-base font-bold text-gray-900">
                    ซ่อนผลจับสลากไว้ชั่วคราว (Privacy Shield)
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    ป้องกันเพื่อนที่อยู่ใกล้แอบเห็นหน้าจอ กดปุ่มด้านล่างเมื่อพร้อมดูผลของคุณ
                  </p>
                </div>
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setPrivacyHidden(false)}
                >
                  <Eye className="h-5 w-5" />
                  แตะเพื่อแสดงผลจับสลาก
                </Button>
              </div>
            ) : result.draw_mode === "secret_santa" ? (
              /* Secret Santa Result */
              <div className="space-y-5">
                <p className="text-sm font-semibold text-gray-500">
                  คุณจับสลากได้ซื้อของขวัญให้...
                </p>

                <div className="flex flex-col items-center">
                  <Avatar className="h-24 w-24 border-4 border-[var(--event-primary)]/30 shadow-md">
                    <AvatarImage
                      src={result.target_avatar_url ?? undefined}
                      alt={result.target_display_name ?? "Recipient"}
                    />
                    <AvatarFallback className="text-3xl">
                      {(result.target_display_name ?? "?").slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>

                  <h3
                    className="mt-4 text-3xl font-black tracking-tight sm:text-4xl"
                    style={{ color: theme.primary }}
                  >
                    {result.target_display_name}
                  </h3>
                </div>

                {result.target_wish_note ? (
                  <div className="mx-auto max-w-md rounded-2xl border border-rose-100 bg-rose-50/70 p-4 text-left">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
                      <Heart className="h-3.5 w-3.5" />
                      คำใบ้ของขวัญ / สิ่งที่ชอบจาก {result.target_display_name}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-gray-800">
                      {result.target_wish_note}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">
                    (ผู้รับไม่ได้ระบุคำใบ้เพิ่มเติม — เลือกของขวัญสุดเซอร์ไพรส์ได้เลย!)
                  </p>
                )}

                {budgetText && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3.5 py-1.5 text-xs font-semibold text-gray-700">
                    <Wallet className="h-3.5 w-3.5" />
                    งบประมาณห้องนี้: {budgetText}
                  </div>
                )}

                <div className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPrivacyHidden(true)}
                  >
                    <EyeOff className="h-4 w-4" />
                    ซ่อนหน้าจอชั่วคราว (กันเพื่อนแอบดู)
                  </Button>
                </div>
              </div>
            ) : (
              /* Gift Number Result */
              <div className="space-y-5">
                <p className="text-sm font-semibold text-gray-500">
                  คุณจับสลากได้ของขวัญหมายเลข...
                </p>

                <div
                  className="mx-auto flex h-36 w-36 flex-col items-center justify-center rounded-3xl text-white shadow-lg"
                  style={{
                    background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
                  }}
                >
                  <Hash className="h-6 w-6 opacity-80" />
                  <span className="font-mono text-6xl font-black leading-none tracking-tight">
                    {result.assigned_gift_number}
                  </span>
                </div>

                {result.target_display_name && (
                  <div className="flex flex-col items-center gap-1.5">
                    <p className="text-xs text-gray-500">เจ้าของของขวัญชิ้นนี้คือ</p>
                    <div className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-4 py-1.5">
                      <Avatar className="h-6 w-6">
                        <AvatarImage
                          src={result.target_avatar_url ?? undefined}
                          alt={result.target_display_name}
                        />
                        <AvatarFallback>
                          {result.target_display_name.slice(0, 1).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-bold text-gray-900">
                        {result.target_display_name}
                      </span>
                    </div>
                  </div>
                )}

                {result.my_brought_gift_number && (
                  <p className="text-xs text-gray-500">
                    (ของขวัญที่คุณนำมาคือหมายเลข{" "}
                    <strong className="font-mono text-gray-800">
                      #{result.my_brought_gift_number}
                    </strong>{" "}
                    — ยืนยันไม่ซ้ำของตัวเอง 100%)
                  </p>
                )}

                <div className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPrivacyHidden(true)}
                  >
                    <EyeOff className="h-4 w-4" />
                    ซ่อนหน้าจอชั่วคราว
                  </Button>
                </div>
              </div>
            )}

            <p className="mt-6 border-t border-gray-100 pt-4 text-[11px] text-gray-400">
              เปิดผลเมื่อ{" "}
              {new Intl.DateTimeFormat("th-TH", {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(result.revealed_at))}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
