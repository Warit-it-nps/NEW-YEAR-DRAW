"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireGlobalAdmin } from "@/lib/auth/guards";
import type { ActionResult } from "@/actions/events";

const uuidSchema = z.string().uuid("รหัสไม่ถูกต้อง");

export async function setEventSuspensionAction(input: {
  eventId: string;
  isSuspended: boolean;
  reason?: string;
}): Promise<ActionResult> {
  if (!uuidSchema.safeParse(input.eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { supabase } = await requireGlobalAdmin();
  const { error } = await supabase.rpc("admin_set_event_suspension", {
    p_event_id: input.eventId,
    p_is_suspended: input.isSuspended,
    p_reason: input.reason?.trim() || null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath(`/events/${input.eventId}`);
  return { ok: true };
}

export async function setUserBanAction(input: {
  userId: string;
  isBanned: boolean;
}): Promise<ActionResult> {
  if (!uuidSchema.safeParse(input.userId).success) {
    return { ok: false, error: "รหัสผู้ใช้ไม่ถูกต้อง" };
  }

  const { supabase } = await requireGlobalAdmin();
  const { error } = await supabase.rpc("admin_set_user_ban", {
    p_user_id: input.userId,
    p_is_banned: input.isBanned,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin");
  return { ok: true };
}

export async function deleteEventAsAdminAction(
  eventId: string
): Promise<ActionResult> {
  if (!uuidSchema.safeParse(eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { supabase } = await requireGlobalAdmin();

  // Clean up Storage assets to preserve Free Tier 1 GB quota
  await supabase.storage
    .from("event-assets")
    .remove([
      `${eventId}/logo.webp`,
      `${eventId}/logo.png`,
      `${eventId}/logo.jpg`,
      `${eventId}/banner.webp`,
      `${eventId}/banner.png`,
      `${eventId}/banner.jpg`,
    ]);

  const { error } = await supabase.from("events").delete().eq("id", eventId);
  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  return { ok: true };
}
