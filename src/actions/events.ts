"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guards";
import { normalizeThemeConfig } from "@/lib/theme";
import { normalizeRoomCode } from "@/lib/utils";
import type { DbEvent, DbEventMember, DrawMode, ParticipationType } from "@/types/database";

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

const uuidSchema = z.string().uuid("รหัสไม่ถูกต้อง");

const themeSchema = z.object({
  preset: z.string().max(40).optional(),
  primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  background: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  surface: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  text: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  drawModeUi: z.enum(["live_stage", "self_draw"]).optional(),
});

const createEventSchema = z.object({
  title: z.string().trim().min(2, "ชื่อกิจกรรมต้องมีอย่างน้อย 2 ตัวอักษร").max(100),
  description: z.string().trim().max(500).optional().nullable(),
  drawMode: z.enum(["secret_santa", "gift_number"]),
  budgetText: z.string().trim().max(100).optional().nullable(),
  rulesText: z.string().trim().max(2000).optional().nullable(),
  eventDate: z.string().optional().nullable(),
  requireApproval: z.boolean().default(false),
  themeConfig: themeSchema.optional(),
  hostDisplayName: z.string().trim().min(1, "กรุณากรอกชื่อของคุณในห้อง").max(60),
  hostParticipationType: z.enum(["exchange", "attend_only"]),
  hostWishNote: z.string().trim().max(300).optional().nullable(),
});

export async function createEventAction(
  rawInput: z.input<typeof createEventSchema>
): Promise<ActionResult<{ eventId: string; roomCode: string }>> {
  const parsed = createEventSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth("/events/new");
  const v = parsed.data;
  const isoDate = v.eventDate ? new Date(v.eventDate).toISOString() : null;

  const { data, error } = await supabase.rpc("create_event", {
    p_title: v.title,
    p_description: v.description || null,
    p_draw_mode: v.drawMode as DrawMode,
    p_budget_text: v.budgetText || null,
    p_rules_text: v.rulesText || null,
    p_event_date: isoDate,
    p_require_approval: v.requireApproval,
    p_theme_config: normalizeThemeConfig(v.themeConfig),
    p_host_display_name: v.hostDisplayName,
    p_host_participation_type: v.hostParticipationType as ParticipationType,
    p_host_wish_note:
      v.hostParticipationType === "exchange" ? v.hostWishNote || null : null,
  });

  if (error || !data) {
    return { ok: false, error: error?.message ?? "ไม่สามารถสร้างห้องได้" };
  }

  const created = data as DbEvent;
  revalidatePath("/dashboard");
  return {
    ok: true,
    data: { eventId: created.id, roomCode: created.room_code },
  };
}

const joinEventSchema = z.object({
  roomCode: z.string().min(6).max(10),
  participationType: z.enum(["exchange", "attend_only"]),
  displayName: z.string().trim().min(1, "กรุณากรอกชื่อเล่นในห้อง").max(60),
  wishNote: z.string().trim().max(300).optional().nullable(),
});

export async function joinEventAction(
  rawInput: z.input<typeof joinEventSchema>
): Promise<ActionResult<{ eventId: string; status: DbEventMember["status"] }>> {
  const parsed = joinEventSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" };
  }

  const code = normalizeRoomCode(parsed.data.roomCode);
  if (code.length !== 6) {
    return { ok: false, error: "รหัสห้องต้องมี 6 หลัก" };
  }

  const { supabase } = await requireAuth(`/join/${code}`);

  const { data, error } = await supabase.rpc("join_event_by_code", {
    p_room_code: code,
    p_participation_type: parsed.data.participationType,
    p_display_name: parsed.data.displayName,
    p_wish_note:
      parsed.data.participationType === "exchange"
        ? parsed.data.wishNote || null
        : null,
  });

  if (error || !data) {
    return { ok: false, error: error?.message ?? "ไม่สามารถเข้าร่วมห้องได้" };
  }

  const member = data as DbEventMember;
  revalidatePath("/dashboard");
  revalidatePath(`/events/${member.event_id}`);
  return {
    ok: true,
    data: { eventId: member.event_id, status: member.status },
  };
}

const updateMyProfileSchema = z.object({
  eventId: uuidSchema,
  displayName: z.string().trim().min(1, "กรุณากรอกชื่อ").max(60),
  wishNote: z.string().trim().max(300).optional().nullable(),
  participationType: z.enum(["exchange", "attend_only"]),
});

export async function updateMyMembershipAction(
  rawInput: z.input<typeof updateMyProfileSchema>
): Promise<ActionResult> {
  const parsed = updateMyProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" };
  }

  const { user, supabase } = await requireAuth(`/events/${parsed.data.eventId}`);
  const { eventId, displayName, wishNote, participationType } = parsed.data;

  const { error } = await supabase
    .from("event_members")
    .update({
      display_name: displayName,
      wish_note: participationType === "exchange" ? wishNote || null : null,
      participation_type: participationType,
    })
    .eq("event_id", eventId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  return { ok: true };
}

export async function leaveEventAction(eventId: string): Promise<ActionResult> {
  if (!uuidSchema.safeParse(eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { user, supabase } = await requireAuth(`/events/${eventId}`);
  const { error } = await supabase
    .from("event_members")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

const updateEventSettingsSchema = z.object({
  eventId: uuidSchema,
  title: z.string().trim().min(2, "ชื่อกิจกรรมต้องมีอย่างน้อย 2 ตัวอักษร").max(100),
  description: z.string().trim().max(500).optional().nullable(),
  drawMode: z.enum(["secret_santa", "gift_number"]),
  budgetText: z.string().trim().max(100).optional().nullable(),
  rulesText: z.string().trim().max(2000).optional().nullable(),
  eventDate: z.string().optional().nullable(),
  requireApproval: z.boolean(),
  revealGiverOnGiftNumber: z.boolean(),
  themeConfig: themeSchema,
});

export async function updateEventSettingsAction(
  rawInput: z.input<typeof updateEventSettingsSchema>
): Promise<ActionResult> {
  const parsed = updateEventSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" };
  }

  const v = parsed.data;
  const { supabase } = await requireAuth(`/events/${v.eventId}/settings`);

  const { error } = await supabase
    .from("events")
    .update({
      title: v.title,
      description: v.description || null,
      draw_mode: v.drawMode,
      budget_text: v.budgetText || null,
      rules_text: v.rulesText || null,
      event_date: v.eventDate ? new Date(v.eventDate).toISOString() : null,
      require_approval: v.requireApproval,
      reveal_giver_on_gift_number: v.revealGiverOnGiftNumber,
      theme_config: normalizeThemeConfig(v.themeConfig),
    })
    .eq("id", v.eventId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/events/${v.eventId}`);
  revalidatePath(`/events/${v.eventId}/settings`);
  revalidatePath(`/events/${v.eventId}/manage`);
  return { ok: true };
}

export async function toggleRoomLockAction(
  eventId: string,
  isLocked: boolean
): Promise<ActionResult> {
  if (!uuidSchema.safeParse(eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth(`/events/${eventId}/manage`);
  const { error } = await supabase
    .from("events")
    .update({ is_locked: isLocked })
    .eq("id", eventId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  return { ok: true };
}

export async function regenerateRoomCodeAction(
  eventId: string
): Promise<ActionResult<{ roomCode: string }>> {
  if (!uuidSchema.safeParse(eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth(`/events/${eventId}/manage`);
  const { data, error } = await supabase.rpc("regenerate_room_code", {
    p_event_id: eventId,
  });

  if (error || !data) {
    return { ok: false, error: error?.message ?? "ไม่สามารถเปลี่ยนรหัสห้องได้" };
  }

  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  return { ok: true, data: { roomCode: String(data) } };
}

export async function updateMemberStatusAction(
  eventId: string,
  memberId: string,
  status: "approved" | "rejected" | "kicked"
): Promise<ActionResult> {
  if (!uuidSchema.safeParse(eventId).success || !uuidSchema.safeParse(memberId).success) {
    return { ok: false, error: "ข้อมูลไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth(`/events/${eventId}/manage`);
  const { error } = await supabase
    .from("event_members")
    .update({ status })
    .eq("id", memberId)
    .eq("event_id", eventId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  return { ok: true };
}

export async function updateMemberRoleAction(
  eventId: string,
  memberId: string,
  role: "staff" | "participant"
): Promise<ActionResult> {
  if (!uuidSchema.safeParse(eventId).success || !uuidSchema.safeParse(memberId).success) {
    return { ok: false, error: "ข้อมูลไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth(`/events/${eventId}/manage`);
  const { error } = await supabase
    .from("event_members")
    .update({ role })
    .eq("id", memberId)
    .eq("event_id", eventId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  revalidatePath(`/events/${eventId}/settings`);
  return { ok: true };
}

const giftCheckinSchema = z.object({
  eventId: uuidSchema,
  memberId: uuidSchema,
  giftBrought: z.boolean().optional(),
  giftReceived: z.boolean().optional(),
  broughtGiftNumber: z.number().int().positive().max(9999).nullable().optional(),
});

export async function updateMemberGiftStatusAction(
  rawInput: z.input<typeof giftCheckinSchema>
): Promise<ActionResult> {
  const parsed = giftCheckinSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "ข้อมูลเช็กอินของขวัญไม่ถูกต้อง" };
  }

  const { eventId, memberId, giftBrought, giftReceived, broughtGiftNumber } = parsed.data;
  const { supabase } = await requireAuth(`/events/${eventId}/manage`);

  const payload: Record<string, unknown> = {};
  if (typeof giftBrought === "boolean") payload.gift_brought = giftBrought;
  if (typeof giftReceived === "boolean") payload.gift_received = giftReceived;
  if (broughtGiftNumber !== undefined) payload.brought_gift_number = broughtGiftNumber;

  const { error } = await supabase
    .from("event_members")
    .update(payload)
    .eq("id", memberId)
    .eq("event_id", eventId);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "หมายเลขของขวัญนี้ถูกใช้ไปแล้วในห้องนี้" };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  return { ok: true };
}

export async function deleteEventAction(
  eventId: string,
  confirmTitle: string
): Promise<ActionResult> {
  if (!uuidSchema.safeParse(eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth(`/events/${eventId}/settings`);

  const { data: event } = await supabase
    .from("events")
    .select("title")
    .eq("id", eventId)
    .single();

  if (!event || event.title.trim() !== confirmTitle.trim()) {
    return { ok: false, error: "ชื่อห้องที่ยืนยันไม่ตรงกัน" };
  }

  // Clean up branding images from Supabase Storage first to protect Free Tier quota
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

  revalidatePath("/dashboard");
  return { ok: true };
}
