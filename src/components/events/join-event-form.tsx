"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Gift, Loader2, PartyPopper, UserPlus } from "lucide-react";
import { joinEventAction } from "@/actions/events";
import type { EventStatus, ParticipationType } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface JoinEventFormProps {
  roomCode: string;
  eventStatus: EventStatus;
  requireApproval: boolean;
  defaultDisplayName: string;
}

export function JoinEventForm({
  roomCode,
  eventStatus,
  requireApproval,
  defaultDisplayName,
}: JoinEventFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const exchangeDisabled = eventStatus !== "open";
  const [participationType, setParticipationType] = useState<ParticipationType>(
    exchangeDisabled ? "attend_only" : "exchange"
  );
  const [displayName, setDisplayName] = useState(defaultDisplayName);
  const [wishNote, setWishNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await joinEventAction({
        roomCode,
        participationType,
        displayName,
        wishNote,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? "ไม่สามารถเข้าร่วมห้องได้");
        return;
      }

      router.push(`/events/${res.data.eventId}`);
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      <div className="space-y-2">
        <Label>เลือกประเภทการเข้าร่วม *</Label>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={exchangeDisabled}
            onClick={() => setParticipationType("exchange")}
            className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all ${
              exchangeDisabled
                ? "cursor-not-allowed border-gray-200 bg-gray-100 opacity-60"
                : participationType === "exchange"
                ? "cursor-pointer border-[var(--event-primary)] bg-white shadow-xs"
                : "cursor-pointer border-gray-200 bg-white/80 hover:border-gray-300"
            }`}
          >
            <Gift
              className="mt-0.5 h-5 w-5 shrink-0"
              style={{ color: "var(--event-primary)" }}
            />
            <div>
              <p className="text-sm font-bold text-gray-900">ร่วมจับสลากของขวัญ</p>
              <p className="mt-0.5 text-xs text-gray-500">
                {exchangeDisabled
                  ? "ห้องนี้เริ่มจับสลากแล้ว ไม่สามารถเพิ่มเข้าวงได้"
                  : "เข้าวงจับสลากรับ-ส่งของขวัญกับเพื่อนในห้อง"}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setParticipationType("attend_only")}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 text-left transition-all ${
              participationType === "attend_only"
                ? "border-[var(--event-primary)] bg-white shadow-xs"
                : "border-gray-200 bg-white/80 hover:border-gray-300"
            }`}
          >
            <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-purple-600" />
            <div>
              <p className="text-sm font-bold text-gray-900">
                เข้าร่วมงานอย่างเดียว
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                มาร่วมสนุก/ดูกติกา ไม่ต้องนำของขวัญมาและไม่ร่วมจับสลาก
              </p>
            </div>
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="joinDisplayName">ชื่อเล่นที่จะแสดงในห้อง *</Label>
        <Input
          id="joinDisplayName"
          required
          maxLength={60}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="เช่น พี่บอย (ทีม Dev)"
        />
      </div>

      {participationType === "exchange" && (
        <div className="space-y-1.5">
          <Label htmlFor="joinWishNote">
            คำใบ้ของขวัญที่ชอบ / สิ่งที่แพ้ (ไม่บังคับ)
          </Label>
          <Input
            id="joinWishNote"
            maxLength={300}
            value={wishNote}
            onChange={(e) => setWishNote(e.target.value)}
            placeholder="เช่น ชอบแก้วเก็บความเย็น / แพ้น้ำหอม"
          />
        </div>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <UserPlus className="h-5 w-5" />
        )}
        {requireApproval ? "ส่งคำขอเข้าร่วมห้อง" : "เข้าร่วมห้องจับสลากเลย"}
      </Button>
    </form>
  );
}
