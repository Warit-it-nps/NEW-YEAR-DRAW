/**
 * Client-side Canvas image resizer & WebP compressor to stay well within
 * Supabase Free Tier's 1 GB Storage quota and 1 MB per-file hard limit.
 */
export async function compressImageToWebP(
  file: File,
  options: { maxWidth: number; maxHeight: number; quality?: number }
): Promise<File> {
  const { maxWidth, maxHeight, quality = 0.82 } = options;

  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(maxWidth / bitmap.width, maxHeight / bitmap.height, 1);
  const targetWidth = Math.max(1, Math.round(bitmap.width * ratio));
  const targetHeight = Math.max(1, Math.round(bitmap.height * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ");
  }

  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality)
  );

  if (!blob) {
    throw new Error("ไม่สามารถบีบอัดรูปภาพได้");
  }

  if (blob.size > 1024 * 1024) {
    const smallerBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.6)
    );
    if (!smallerBlob || smallerBlob.size > 1024 * 1024) {
      throw new Error("ไฟล์รูปภาพมีขนาดเกิน 1 MB หลังบีบอัด กรุณาเลือกรูปที่เล็กลง");
    }
    return new File([smallerBlob], "asset.webp", { type: "image/webp" });
  }

  return new File([blob], "asset.webp", { type: "image/webp" });
}
