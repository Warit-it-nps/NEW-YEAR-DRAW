import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MAX_BYTES = 1024 * 1024; // 1 MB hard cap
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const assetTypeSchema = z.enum(["logo", "banner"]);

function detectImageType(
  bytes: Uint8Array
): { mime: string; ext: "webp" | "png" | "jpg" } | null {
  if (bytes.length < 12) return null;

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  // PNG: 89 50 4E 47
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  return null;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id || session.user.isBanned) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { eventId } = await context.params;
  if (!UUID_RE.test(eventId)) {
    return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
  }

  const formData = await request.formData();
  const assetTypeRaw = formData.get("assetType");
  const file = formData.get("file");

  const parsedType = assetTypeSchema.safeParse(assetTypeRaw);
  if (!parsedType.success) {
    return NextResponse.json({ error: "Invalid assetType" }, { status: 400 });
  }

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "กรุณาเลือกไฟล์รูปภาพ" }, { status: 400 });
  }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "ขนาดไฟล์ต้องไม่เกิน 1 MB" },
      { status: 400 }
    );
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const detected = detectImageType(buffer);
  if (!detected) {
    return NextResponse.json(
      { error: "รองรับเฉพาะไฟล์รูปภาพ WebP, PNG หรือ JPEG เท่านั้น" },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient(
    session.user.id,
    session.user.globalRole
  );

  // Verify caller is Host before touching storage
  const { data: membership } = await supabase
    .from("event_members")
    .select("role, status")
    .eq("event_id", eventId)
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (!membership || membership.status !== "approved" || membership.role !== "host") {
    return NextResponse.json(
      { error: "เฉพาะ Host เท่านั้นที่อัปโหลดรูปภาพห้องได้" },
      { status: 403 }
    );
  }

  const assetType = parsedType.data;
  const objectPath = `${eventId}/${assetType}.${detected.ext}`;

  // Remove older extensions of the same assetType so zero orphan files remain
  const stalePaths = (["webp", "png", "jpg"] as const)
    .filter((ext) => ext !== detected.ext)
    .map((ext) => `${eventId}/${assetType}.${ext}`);
  if (stalePaths.length > 0) {
    await supabase.storage.from("event-assets").remove(stalePaths);
  }

  const { error: uploadError } = await supabase.storage
    .from("event-assets")
    .upload(objectPath, buffer, {
      contentType: detected.mime,
      upsert: true,
      cacheControl: "3600",
    });

  if (uploadError) {
    return NextResponse.json(
      { error: `อัปโหลดไม่สำเร็จ: ${uploadError.message}` },
      { status: 400 }
    );
  }

  const { data: publicUrlData } = supabase.storage
    .from("event-assets")
    .getPublicUrl(objectPath);

  const versionedUrl = `${publicUrlData.publicUrl}?v=${Date.now()}`;
  const column = assetType === "logo" ? "logo_url" : "banner_url";

  const { error: updateError } = await supabase
    .from("events")
    .update({ [column]: versionedUrl })
    .eq("id", eventId);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  return NextResponse.json({ url: versionedUrl });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id || session.user.isBanned) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { eventId } = await context.params;
  if (!UUID_RE.test(eventId)) {
    return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const parsedType = assetTypeSchema.safeParse(searchParams.get("assetType"));
  if (!parsedType.success) {
    return NextResponse.json({ error: "Invalid assetType" }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient(
    session.user.id,
    session.user.globalRole
  );

  const assetType = parsedType.data;
  const column = assetType === "logo" ? "logo_url" : "banner_url";

  const { error: updateError } = await supabase
    .from("events")
    .update({ [column]: null })
    .eq("id", eventId);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 403 });
  }

  await supabase.storage
    .from("event-assets")
    .remove([
      `${eventId}/${assetType}.webp`,
      `${eventId}/${assetType}.png`,
      `${eventId}/${assetType}.jpg`,
    ]);

  return NextResponse.json({ ok: true });
}
