import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { requireGlobalAdmin } from "@/lib/auth/guards";
import {
  AdminDashboardClient,
  type AdminAuditLogRow,
  type AdminEventRow,
} from "@/components/admin/admin-dashboard-client";
import type { DbEvent, DbUser } from "@/types/database";

export default async function AdminPage() {
  const { user, supabase } = await requireGlobalAdmin();

  const [eventsRes, usersRes, membersRes, logsRes] = await Promise.all([
    supabase.from("events").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("users").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("event_members").select("event_id, status").eq("status", "approved"),
    supabase
      .from("event_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const users = (usersRes.data ?? []) as DbUser[];
  const userMap = new Map(users.map((u) => [u.id, u.display_name]));

  const memberCountByEvent = new Map<string, number>();
  for (const row of membersRes.data ?? []) {
    const evId = row.event_id as string;
    memberCountByEvent.set(evId, (memberCountByEvent.get(evId) ?? 0) + 1);
  }

  const rawEvents = (eventsRes.data ?? []) as DbEvent[];
  const eventTitleMap = new Map(rawEvents.map((e) => [e.id, e.title]));

  const events: AdminEventRow[] = rawEvents.map((ev) => ({
    ...ev,
    host_name: userMap.get(ev.host_user_id) ?? "Unknown",
    member_count: memberCountByEvent.get(ev.id) ?? 0,
  }));

  const auditLogs: AdminAuditLogRow[] = (logsRes.data ?? []).map((log) => ({
    id: log.id as string,
    event_id: (log.event_id as string | null) ?? null,
    event_title: log.event_id ? eventTitleMap.get(log.event_id as string) ?? null : null,
    actor_name: log.actor_user_id
      ? userMap.get(log.actor_user_id as string) ?? null
      : null,
    action: log.action as string,
    metadata: (log.metadata as Record<string, unknown>) ?? {},
    created_at: log.created_at as string,
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          กลับหน้า Dashboard
        </Link>
        <div className="mt-2 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-900 text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">
              Global Admin Dashboard
            </h1>
            <p className="text-xs text-gray-500">
              Super Admin: {user.email ?? user.name} • ตรวจสอบภาพรวม ระงับห้อง และดู Audit Logs
            </p>
          </div>
        </div>
      </div>

      <AdminDashboardClient
        currentAdminId={user.id}
        events={events}
        users={users}
        auditLogs={auditLogs}
      />
    </div>
  );
}
