"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guards";
import type { ActionResult } from "@/actions/events";

const uuidSchema = z.string().uuid("รหัสห้องไม่ถูกต้อง");

export interface StartDrawResponse {
  event_id: string;
  round: number;
  participants_count: number;
  status: "drawing";
}

/**
 * Host-only Server Action: invokes transactional PostgreSQL `start_event_draw` RPC
 * with FOR UPDATE row locking and CSPRNG Sattolo Derangement.
 */
export async function startEventDrawAction(
  eventId: string
): Promise<ActionResult<StartDrawResponse>> {
  if (!uuidSchema.safeParse(eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth(`/events/${eventId}`);
  const { data, error } = await supabase.rpc("start_event_draw", {
    p_event_id: eventId,
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? "ไม่สามารถเริ่มการจับสลากได้",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  revalidatePath(`/events/${eventId}/draw`);
  revalidatePath(`/events/${eventId}/settings`);

  return { ok: true, data: data as StartDrawResponse };
}

/**
 * Host-only Server Action: invokes transactional PostgreSQL `reset_event_draw` RPC
 * to clear the current round and re-open the room.
 */
export async function resetEventDrawAction(
  eventId: string
): Promise<ActionResult> {
  if (!uuidSchema.safeParse(eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth(`/events/${eventId}`);
  const { error } = await supabase.rpc("reset_event_draw", {
    p_event_id: eventId,
  });

  if (error) {
    return {
      ok: false,
      error: error.message ?? "ไม่สามารถรีเซ็ตการจับสลากได้",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  revalidatePath(`/events/${eventId}/draw`);
  revalidatePath(`/events/${eventId}/settings`);

  return { ok: true };
}

/**
 * Host-only Server Action: opens or closes individual result reveal in `self_draw` mode.
 */
export async function setSelfRevealOpenAction(
  eventId: string,
  open: boolean
): Promise<ActionResult<{ open: boolean }>> {
  if (!uuidSchema.safeParse(eventId).success) {
    return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };
  }

  const { supabase } = await requireAuth(`/events/${eventId}`);
  const { data, error } = await supabase.rpc("host_set_self_reveal_open", {
    p_event_id: eventId,
    p_open: open,
  });

  if (error) {
    return {
      ok: false,
      error: error.message ?? "ไม่สามารถเปลี่ยนสถานะการเปิดชื่อได้",
    };
  }

  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  revalidatePath(`/events/${eventId}/draw`);

  return { ok: true, data: { open: Boolean(data) } };
}
