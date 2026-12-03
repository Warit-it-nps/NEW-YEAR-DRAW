import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAuth } from "@/lib/auth/guards";
import { CreateEventForm } from "@/components/events/create-event-form";

export default async function NewEventPage() {
  const { user } = await requireAuth("/events/new");

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับหน้า Dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold text-gray-900 sm:text-3xl">
          สร้างห้องจับสลากของขวัญใหม่
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          กำหนดธีม โหมดการจับสลาก และกติกาของกลุ่มคุณได้ทันที
        </p>
      </div>

      <CreateEventForm defaultHostName={user.name ?? "ผู้จัดงาน"} />
    </div>
  );
}
