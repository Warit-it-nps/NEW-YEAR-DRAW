"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Link2,
  Lock,
  LockOpen,
  RefreshCw,
  Loader2,
} from "lucide-react";
import {
  regenerateRoomCodeAction,
  toggleRoomLockAction,
} from "@/actions/events";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RoomQrCode } from "@/components/events/room-qr-code";

interface InviteShareCardProps {
  eventId: string;
  eventTitle?: string;
  initialRoomCode: string;
  initialIsLocked: boolean;
  appUrl: string;
  canManageLockAndCode: boolean;
}

export function InviteShareCard({
  eventId,
  eventTitle,
  initialRoomCode,
  initialIsLocked,
  appUrl,
  canManageLockAndCode,
}: InviteShareCardProps) {
  const router = useRouter();
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [isLocked, setIsLocked] = useState(initialIsLocked);

  useEffect(() => {
    setRoomCode(initialRoomCode);
    setIsLocked(initialIsLocked);
  }, [initialRoomCode, initialIsLocked]);
  const [copiedTarget, setCopiedTarget] = useState<"code" | "link" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const normalizedOrigin = appUrl.replace(/\/$/, "");
  const inviteLink = `${normalizedOrigin}/join/${roomCode}`;

  const handleCopy = async (text: string, target: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      setError("ไม่สามารถคัดลอกได้ กรุณาคัดลอกด้วยตนเอง");
    }
  };

  const handleToggleLock = () => {
    setError(null);
    const nextLocked = !isLocked;
    startTransition(async () => {
      const res = await toggleRoomLockAction(eventId, nextLocked);
      if (!res.ok) {
        setError(res.error ?? "ไม่สามารถเปลี่ยนสถานะล็อกห้องได้");
        return;
      }
      setIsLocked(nextLocked);
      router.refresh();
    });
  };

  const handleRegenerateCode = () => {
    if (
      !window.confirm(
        "ยืนยันเปลี่ยนรหัสห้องใหม่? ลิงก์เชิญและรหัสเดิมจะใช้งานไม่ได้ทันที (สมาชิกที่เข้าห้องแล้วจะยังอยู่เหมือนเดิม)"
      )
    ) {
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await regenerateRoomCodeAction(eventId);
      if (!res.ok || !res.data) {
        setError(res.error ?? "ไม่สามารถสุ่มรหัสห้องใหม่ได้");
        return;
      }
      setRoomCode(res.data.roomCode);
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">เชิญเพื่อนเข้าห้อง (Invite-Only)</CardTitle>
            <CardDescription>
              แชร์ลิงก์หรือรหัส 6 หลักให้เฉพาะคนในกลุ่มของคุณ
            </CardDescription>
          </div>
          <Badge variant={isLocked ? "destructive" : "success"}>
            {isLocked ? (
              <>
                <Lock className="h-3 w-3" />
                ปิดรับคนเพิ่ม (Locked)
              </>
            ) : (
              <>
                <LockOpen className="h-3 w-3" />
                เปิดรับสมาชิก
              </>
            )}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {/* Room Code */}
          <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5">
            <div>
              <p className="text-[11px] font-medium text-gray-500">Room Code</p>
              <p className="font-mono text-xl font-extrabold tracking-[0.2em] text-gray-900">
                {roomCode}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleCopy(roomCode, "code")}
            >
              {copiedTarget === "code" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  คัดลอกแล้ว
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  คัดลอก
                </>
              )}
            </Button>
          </div>

          {/* Invite Link */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-gray-500">Invite Link</p>
              <p className="truncate font-mono text-xs text-gray-700">
                {inviteLink}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              className="shrink-0"
              onClick={() => handleCopy(inviteLink, "link")}
            >
              {copiedTarget === "link" ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  คัดลอกแล้ว
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  แชร์ลิงก์
                </>
              )}
            </Button>
          </div>
        </div>

        <RoomQrCode
          roomCode={roomCode}
          eventTitle={eventTitle}
          appUrl={appUrl}
          variant="card"
        />

        {canManageLockAndCode && (
          <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
            <Button
              type="button"
              variant={isLocked ? "secondary" : "outline"}
              size="sm"
              disabled={isPending}
              onClick={handleToggleLock}
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isLocked ? (
                <LockOpen className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              {isLocked ? "ปลดล็อกห้อง (เปิดรับคนเพิ่ม)" : "ล็อกห้อง (ปิดรับคนเพิ่ม)"}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={handleRegenerateCode}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              สุ่มโค้ดใหม่ (หากลิงก์หลุด)
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
