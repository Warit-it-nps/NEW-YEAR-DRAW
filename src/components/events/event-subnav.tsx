"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Gift, Home, Settings, Tv, Users } from "lucide-react";
import type {
  DrawExperience,
  EventRole,
  EventStatus,
  ParticipationType,
} from "@/types/database";

interface EventSubnavProps {
  eventId: string;
  role: EventRole;
  status: EventStatus;
  participationType: ParticipationType;
  drawModeUi?: DrawExperience;
}

export function EventSubnav({
  eventId,
  role,
  status,
  participationType,
  drawModeUi = "live_stage",
}: EventSubnavProps) {
  const pathname = usePathname();
  const base = `/events/${eventId}`;
  const isManager = role === "host" || role === "staff";

  const tabs = [
    { href: base, label: "หน้าห้อง", icon: Home, show: true },
    {
      href: `${base}/stage`,
      label: "เวทีจับสลาก",
      icon: Tv,
      show: isManager && drawModeUi !== "self_draw",
    },
    {
      href: `${base}/draw`,
      label: "ลุ้นผล",
      icon: Gift,
      show: status !== "open" && (participationType === "exchange" || !isManager),
    },
    {
      href: `${base}/manage`,
      label: "สมาชิก",
      icon: Users,
      show: isManager,
    },
    {
      href: `${base}/settings`,
      label: "ตั้งค่า",
      icon: Settings,
      show: role === "host",
    },
  ].filter((t) => t.show);

  return (
    <div className="space-y-3">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        กลับหน้า Dashboard
      </Link>

      <nav
        aria-label="เมนูภายในห้อง"
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all ${
                active
                  ? "bg-[var(--event-primary)] text-white shadow-xs"
                  : "border border-gray-200/80 bg-white/90 text-gray-700 hover:bg-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
