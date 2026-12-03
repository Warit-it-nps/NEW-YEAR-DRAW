import { AlertTriangle, Settings } from "lucide-react";
import { requireEventAccess } from "@/lib/auth/guards";
import { EventThemeShell } from "@/components/events/event-theme-shell";
import { EventSubnav } from "@/components/events/event-subnav";
import { EventSettingsPanel } from "@/components/events/event-settings-panel";
import type { DbEventMember } from "@/types/database";

export default async function EventSettingsPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  // Strictly Host ONLY
  const { event, membership, supabase } = await requireEventAccess(eventId, [
    "host",
  ]);

  const { data: staffRaw } = await supabase
    .from("event_members")
    .select("*")
    .eq("event_id", eventId)
    .eq("role", "staff")
    .eq("status", "approved")
    .order("display_name", { ascending: true });

  const staffMembers = (staffRaw ?? []) as DbEventMember[];

  return (
    <EventThemeShell theme={event.theme_config}>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:py-8">
        <EventSubnav
          eventId={event.id}
          role={membership.role}
          status={event.status}
          participationType={membership.participation_type}
        />

        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-gray-900">
            <Settings className="h-6 w-6" style={{ color: "var(--event-primary)" }} />
            ตั้งค่าห้อง & Dynamic Branding
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            เฉพาะ Host เท่านั้น — ปรับแต่งธีม โลโก้ แบนเนอร์ กติกา และทีมงานของห้อง{" "}
            <strong>{event.title}</strong>
          </p>
        </div>

        {event.is_suspended && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">ห้องนี้ถูกระงับการใช้งานโดย Global Admin</p>
              <p className="mt-0.5">
                ไม่สามารถบันทึกการแก้ไขได้ในขณะนี้
                {event.suspended_reason ? ` (เหตุผล: ${event.suspended_reason})` : ""}
              </p>
            </div>
          </div>
        )}

        <EventSettingsPanel event={event} staffMembers={staffMembers} />
      </div>
    </EventThemeShell>
  );
}
