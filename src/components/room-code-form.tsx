"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { normalizeRoomCode } from "@/lib/utils";

export function RoomCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(code);
    if (cleaned.length !== 6) {
      setError("กรุณากรอกรหัสห้องให้ครบ 6 หลัก");
      return;
    }
    setError(null);
    router.push(`/join/${cleaned}`);
  };

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={code}
            onChange={(e) => {
              setCode(normalizeRoomCode(e.target.value));
              if (error) setError(null);
            }}
            placeholder="กรอกรหัสห้อง 6 หลัก (เช่น NY26AB)"
            maxLength={6}
            aria-label="รหัสห้อง 6 หลัก"
            className="pl-10 font-mono text-base uppercase tracking-[0.2em]"
          />
        </div>
        <Button type="submit" size="lg" className="shrink-0">
          เข้าห้อง
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </form>
  );
}
