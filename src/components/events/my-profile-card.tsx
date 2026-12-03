"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Gift, Loader2, LogOut, PartyPopper, Save } from "lucide-react";
import { leaveEventAction, updateMyMembershipAction } from "@/actions/events";
import type { DbEventMember, EventStatus, ParticipationType } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface MyProfileCardProps {
  eventId: string;
  eventStatus: EventStatus;
  isSuspended: boolean;
  membership: DbEventMember;
}

export function MyProfileCard({
  eventId,
  eventStatus,
  isSuspended,
  membership,
}: MyProfileCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [displayName, setDisplayName] = useState(membership.display_name);
  const [wishNote, setWishNote] = useState(membership.wish_note ?? "");
  const [participationType, setParticipationType] = useState<ParticipationType>(
    membership.participation_type
  );
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const canChangeParticipation = eventStatus === "open" && !isSuspended;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await updateMyMembershipAction({
        eventId,
        displayName,
        wishNote,
        participationType,
      });

      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "บันทึกไม่สำเร็จ" });
        return;
      }

      setFeedback({ type: "ok", text: "บันทึกข้อมูลของคุณแล้ว" });
      router.refresh();
    });
  };

  const handleLeave = () => {
    if (!window.confirm("ยืนยันออกจากห้องจับสลากนี้?")) return;

    startTransition(async () => {
      const res = await leaveEventAction(eventId);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "ไม่สามารถออกจากห้องได้" });
        return;
      }
      router.push("/dashboard");
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">ข้อมูลของคุณในห้องนี้</CardTitle>
        <CardDescription>
          แก้ไขชื่อเล่น คำใบ้ของขวัญ หรือสลับสถานะการจับสลากได้ก่อนเริ่มสุ่ม
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          {feedback && (
            <p
              className={`rounded-lg px-3 py-2 text-xs font-medium ${
                feedback.type === "ok"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canChangeParticipation}
              onClick={() => setParticipationType("exchange")}
              className={`flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-semibold transition-all ${
                participationType === "exchange"
                  ? "border-[var(--event-primary)] bg-white"
                  : "border-gray-200 bg-gray-50/60 text-gray-600"
              } ${!canChangeParticipation ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
            >
              <Gift className="h-4 w-4 shrink-0" style={{ color: "var(--event-primary)" }} />
              ร่วมจับของขวัญ
            </button>

            <button
              type="button"
              disabled={!canChangeParticipation}
              onClick={() => setParticipationType("attend_only")}
              className={`flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-semibold transition-all ${
                participationType === "attend_only"
                  ? "border-[var(--event-primary)] bg-white"
                  : "border-gray-200 bg-gray-50/60 text-gray-600"
              } ${!canChangeParticipation ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
            >
              <PartyPopper className="h-4 w-4 shrink-0 text-purple-600" />
              เข้าร่วมงานอย่างเดียว
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="myDisplayName" className="text-xs">ชื่อเล่นในห้อง</Label>
              <Input
                id="myDisplayName"
                required
                maxLength={60}
                disabled={isSuspended}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            {participationType === "exchange" && (
              <div className="space-y-1">
                <Label htmlFor="myWishNote" className="text-xs">
                  คำใบ้ของขวัญ / สิ่งที่แพ้
                </Label>
                <Input
                  id="myWishNote"
                  maxLength={300}
                  disabled={isSuspended}
                  value={wishNote}
                  onChange={(e) => setWishNote(e.target.value)}
                  placeholder="เช่น ชอบกาแฟดริป / ไม่ทานถั่ว"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button type="submit" size="sm" disabled={isPending || isSuspended}>
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              บันทึกการเปลี่ยนแปลง
            </Button>

            {membership.role !== "host" && eventStatus === "open" && !isSuspended && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                disabled={isPending}
                onClick={handleLeave}
              >
                <LogOut className="h-4 w-4" />
                ออกจากห้องนี้
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
