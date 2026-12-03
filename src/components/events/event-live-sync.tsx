"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface EventLiveSyncProps {
  eventId: string;
  intervalMs?: number;
}

/**
 * Visibility-aware Realtime Sync:
 * Polls `/api/events/[eventId]/pulse` every few seconds while the tab is visible
 * and triggers `router.refresh()` ONLY when the room state fingerprint changes.
 * Keeps Supabase JWTs strictly server-side and works reliably on mobile/LINE browsers.
 */
export function EventLiveSync({
  eventId,
  intervalMs = 3500,
}: EventLiveSyncProps) {
  const router = useRouter();
  const lastSignatureRef = useRef<string | null>(null);
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    let active = true;

    const poll = async () => {
      if (!active || document.visibilityState !== "visible") return;

      try {
        const res = await fetch(`/api/events/${eventId}/pulse`, {
          cache: "no-store",
        });
        if (!res.ok) {
          setConnected(false);
          return;
        }

        const data = (await res.json()) as { signature?: string };
        setConnected(true);

        if (!data.signature) return;
        if (lastSignatureRef.current === null) {
          lastSignatureRef.current = data.signature;
          return;
        }

        if (lastSignatureRef.current !== data.signature) {
          lastSignatureRef.current = data.signature;
          router.refresh();
        }
      } catch {
        setConnected(false);
      }
    };

    // Baseline signature immediately on mount
    void poll();

    const timer = setInterval(() => {
      void poll();
    }, intervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void poll();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [eventId, intervalMs, router]);

  return (
    <span
      title={connected ? "อัปเดตข้อมูลห้องอัตโนมัติ" : "กำลังเชื่อมต่อใหม่..."}
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-2xs"
    >
      <span className="relative flex h-2 w-2">
        {connected && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ${
            connected ? "bg-emerald-500" : "bg-amber-400"
          }`}
        />
      </span>
      {connected ? "Live อัปเดตอัตโนมัติ" : "กำลังซิงก์..."}
    </span>
  );
}
