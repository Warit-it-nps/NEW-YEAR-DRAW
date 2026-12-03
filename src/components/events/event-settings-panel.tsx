"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Gift,
  Hash,
  ImagePlus,
  Loader2,
  Palette,
  Save,
  Shield,
  ShieldOff,
  Trash2,
  Upload,
} from "lucide-react";
import {
  deleteEventAction,
  updateEventSettingsAction,
  updateMemberRoleAction,
} from "@/actions/events";
import { compressImageToWebP } from "@/lib/image-compress";
import { normalizeThemeConfig, THEME_PRESETS } from "@/lib/theme";
import type { DbEvent, DbEventMember, DrawMode, ThemeConfig } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

interface EventSettingsPanelProps {
  event: DbEvent;
  staffMembers: DbEventMember[];
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function EventSettingsPanel({ event, staffMembers }: EventSettingsPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState(event.title);
  const [description, setDescription] = useState(event.description ?? "");
  const [drawMode, setDrawMode] = useState<DrawMode>(event.draw_mode);
  const [budgetText, setBudgetText] = useState(event.budget_text ?? "");
  const [rulesText, setRulesText] = useState(event.rules_text ?? "");
  const [eventDate, setEventDate] = useState(toDatetimeLocalValue(event.event_date));
  const [requireApproval, setRequireApproval] = useState(event.require_approval);
  const [revealGiverOnGiftNumber, setRevealGiverOnGiftNumber] = useState(
    event.reveal_giver_on_gift_number
  );

  const [theme, setTheme] = useState<ThemeConfig>(
    normalizeThemeConfig(event.theme_config)
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(event.logo_url);
  const [bannerUrl, setBannerUrl] = useState<string | null>(event.banner_url);
  const [uploading, setUploading] = useState<"logo" | "banner" | null>(null);

  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const drawStarted = event.status !== "open";

  const handleUploadAsset = async (
    assetType: "logo" | "banner",
    file: File | undefined
  ) => {
    if (!file) return;
    setFeedback(null);
    setUploading(assetType);

    try {
      const compressed = await compressImageToWebP(
        file,
        assetType === "logo"
          ? { maxWidth: 400, maxHeight: 400, quality: 0.85 }
          : { maxWidth: 1200, maxHeight: 480, quality: 0.82 }
      );

      const formData = new FormData();
      formData.append("assetType", assetType);
      formData.append("file", compressed);

      const res = await fetch(`/api/events/${event.id}/assets`, {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { url?: string; error?: string };

      if (!res.ok || !json.url) {
        throw new Error(json.error ?? "อัปโหลดไม่สำเร็จ");
      }

      if (assetType === "logo") {
        setLogoUrl(json.url);
      } else {
        setBannerUrl(json.url);
      }

      setFeedback({
        type: "ok",
        text: `อัปโหลด${assetType === "logo" ? "โลโก้" : "แบนเนอร์"}เรียบร้อยแล้ว (บีบอัด WebP อัตโนมัติ)`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการอัปโหลด",
      });
    } finally {
      setUploading(null);
    }
  };

  const handleRemoveAsset = async (assetType: "logo" | "banner") => {
    setFeedback(null);
    setUploading(assetType);
    try {
      const res = await fetch(
        `/api/events/${event.id}/assets?assetType=${assetType}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error ?? "ลบไฟล์ไม่สำเร็จ");
      }
      if (assetType === "logo") setLogoUrl(null);
      else setBannerUrl(null);
      setFeedback({ type: "ok", text: "ลบรูปภาพเรียบร้อยแล้ว" });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "ลบไฟล์ไม่สำเร็จ",
      });
    } finally {
      setUploading(null);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await updateEventSettingsAction({
        eventId: event.id,
        title,
        description,
        drawMode,
        budgetText,
        rulesText,
        eventDate: eventDate || null,
        requireApproval,
        revealGiverOnGiftNumber,
        themeConfig: theme,
      });

      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "บันทึกการตั้งค่าไม่สำเร็จ" });
        return;
      }

      setFeedback({ type: "ok", text: "บันทึกการตั้งค่าและธีมห้องเรียบร้อยแล้ว" });
      router.refresh();
    });
  };

  const handleDemoteStaff = (memberId: string, name: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateMemberRoleAction(event.id, memberId, "participant");
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "ไม่สามารถถอดถอนทีมงานได้" });
        return;
      }
      setFeedback({ type: "ok", text: `ถอดถอนสิทธิ์ Event Staff ของ ${name} แล้ว` });
      router.refresh();
    });
  };

  const handleDeleteEvent = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteEventAction(event.id, deleteConfirm);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "ไม่สามารถลบห้องได้" });
        return;
      }
      router.push("/dashboard?deleted=1");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Dynamic Branding: Live Preview + Logo & Banner Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ImagePlus className="h-5 w-5" style={{ color: theme.primary }} />
            โลโก้ & แบนเนอร์ประจำห้อง (Free Tier WebP ≤ 1 MB)
          </CardTitle>
          <CardDescription>
            ระบบจะบีบอัดเป็นไฟล์ WebP อัตโนมัติก่อนอัปโหลดและเขียนทับไฟล์เดิมเพื่อประหยัดพื้นที่
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Real-time Live Preview */}
          <div
            className="overflow-hidden rounded-2xl border border-gray-200 shadow-xs"
            style={{ backgroundColor: theme.background, color: theme.text }}
          >
            {bannerUrl ? (
              <div className="relative h-36 w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={bannerUrl}
                  alt="ตัวอย่างแบนเนอร์"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-center gap-3 text-white">
                  {logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl}
                      alt="ตัวอย่างโลโก้"
                      className="h-12 w-12 rounded-xl border-2 border-white bg-white object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-lg font-extrabold">{title || "ชื่อกิจกรรม"}</p>
                    {budgetText && <p className="text-xs opacity-90">งบประมาณ: {budgetText}</p>}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="flex items-center gap-3 p-5 text-white"
                style={{
                  background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
                }}
              >
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt="ตัวอย่างโลโก้"
                    className="h-12 w-12 rounded-xl border-2 border-white bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
                    <Gift className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-lg font-extrabold">{title || "ชื่อกิจกรรม"}</p>
                  {budgetText && <p className="text-xs opacity-90">งบประมาณ: {budgetText}</p>}
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Logo Uploader */}
            <div className="rounded-xl border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-gray-900">โลโก้กลุ่ม (สี่เหลี่ยมจัตุรัส)</p>
                {logoUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-red-600"
                    disabled={uploading !== null}
                    onClick={() => handleRemoveAsset("logo")}
                  >
                    ลบโลโก้
                  </Button>
                )}
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-xs font-semibold text-gray-700 hover:bg-gray-100">
                {uploading === "logo" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {uploading === "logo" ? "กำลังบีบอัดและอัปโหลด..." : "เลือกรูปโลโก้ใหม่"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploading !== null}
                  onChange={(e) => handleUploadAsset("logo", e.target.files?.[0])}
                />
              </label>
            </div>

            {/* Banner Uploader */}
            <div className="rounded-xl border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-gray-900">แบนเนอร์หัวห้อง (แนวนอน)</p>
                {bannerUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-red-600"
                    disabled={uploading !== null}
                    onClick={() => handleRemoveAsset("banner")}
                  >
                    ลบแบนเนอร์
                  </Button>
                )}
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-xs font-semibold text-gray-700 hover:bg-gray-100">
                {uploading === "banner" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {uploading === "banner" ? "กำลังบีบอัดและอัปโหลด..." : "เลือกรูปแบนเนอร์ใหม่"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploading !== null}
                  onChange={(e) => handleUploadAsset("banner", e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Theme Colors & Event Details Form */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette className="h-5 w-5" style={{ color: theme.primary }} />
              ธีมสีประจำห้อง (Dynamic CSS Variables)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {THEME_PRESETS.map((preset) => {
                const active = theme.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setTheme(preset.config)}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 p-2.5 text-left text-xs font-semibold ${
                      active ? "border-gray-900 bg-gray-50" : "border-gray-200 bg-white"
                    }`}
                  >
                    <span
                      className="h-6 w-6 shrink-0 rounded-lg border border-black/10"
                      style={{
                        background: `linear-gradient(135deg, ${preset.config.primary} 50%, ${preset.config.secondary} 50%)`,
                      }}
                    />
                    <span className="truncate">{preset.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(
                [
                  { key: "primary", label: "สีหลัก" },
                  { key: "secondary", label: "สีรอง" },
                  { key: "background", label: "พื้นหลังหน้าห้อง" },
                ] as const
              ).map((c) => (
                <div key={c.key} className="space-y-1">
                  <Label className="text-xs">{c.label}</Label>
                  <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5">
                    <input
                      type="color"
                      value={theme[c.key]}
                      onChange={(e) =>
                        setTheme({ ...theme, preset: "custom", [c.key]: e.target.value })
                      }
                      className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent"
                    />
                    <span className="font-mono text-xs uppercase text-gray-600">
                      {theme[c.key]}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">รายละเอียดกิจกรรม & กติกา</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="setTitle">ชื่อกิจกรรม *</Label>
              <Input
                id="setTitle"
                required
                minLength={2}
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setDesc">คำอธิบาย</Label>
              <Input
                id="setDesc"
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>
                โหมดการจับสลาก{" "}
                {drawStarted && (
                  <span className="text-xs font-normal text-amber-700">
                    (ล็อกไว้เพราะเริ่มจับสลากแล้ว)
                  </span>
                )}
              </Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={drawStarted}
                  onClick={() => setDrawMode("secret_santa")}
                  className={`flex items-center gap-2.5 rounded-xl border-2 p-3 text-left text-sm font-semibold ${
                    drawMode === "secret_santa"
                      ? "border-[var(--event-primary)] bg-white"
                      : "border-gray-200 bg-gray-50"
                  } ${drawStarted ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                >
                  <Gift className="h-4 w-4" style={{ color: theme.primary }} />
                  Secret Santa (จับคู่คน)
                </button>
                <button
                  type="button"
                  disabled={drawStarted}
                  onClick={() => setDrawMode("gift_number")}
                  className={`flex items-center gap-2.5 rounded-xl border-2 p-3 text-left text-sm font-semibold ${
                    drawMode === "gift_number"
                      ? "border-[var(--event-primary)] bg-white"
                      : "border-gray-200 bg-gray-50"
                  } ${drawStarted ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                >
                  <Hash className="h-4 w-4" style={{ color: theme.primary }} />
                  จับเบอร์ของขวัญ (1..N)
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>รูปแบบการเปิดผลจับสลาก</Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTheme({ ...theme, drawModeUi: "live_stage" })}
                  className={`flex cursor-pointer flex-col gap-0.5 rounded-xl border-2 p-3 text-left transition-all ${
                    theme.drawModeUi !== "self_draw"
                      ? "border-[var(--event-primary)] bg-white"
                      : "border-gray-200 bg-gray-50"
                  }`}
                >
                  <span className="text-sm font-bold text-gray-900">
                    🎬 จับทีละคนบนหน้าจอผู้จัดงาน (แนะนำ)
                  </span>
                  <span className="text-xs text-gray-500">
                    Host/Staff กดจับทีละคนบนเวทีกลาง ทุกคนลุ้นสดพร้อมกัน (กดจับก่อนคิวไม่ได้)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme({ ...theme, drawModeUi: "self_draw" })}
                  className={`flex cursor-pointer flex-col gap-0.5 rounded-xl border-2 p-3 text-left transition-all ${
                    theme.drawModeUi === "self_draw"
                      ? "border-[var(--event-primary)] bg-white"
                      : "border-gray-200 bg-gray-50"
                  }`}
                >
                  <span className="text-sm font-bold text-gray-900">
                    📱 ต่างคนต่างกดจับเองบนมือถือ
                  </span>
                  <span className="text-xs text-gray-500">
                    ทุกคนกดเปิดผลของตัวเองเป็นความลับ (เหมาะกับ Secret Santa ที่ห้ามใครรู้)
                  </span>
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="setBudget">งบประมาณของขวัญ</Label>
                <Input
                  id="setBudget"
                  maxLength={100}
                  value={budgetText}
                  onChange={(e) => setBudgetText(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setDate">วันเวลานัดจัดงาน</Label>
                <Input
                  id="setDate"
                  type="datetime-local"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setRules">กติกาประจำกลุ่ม</Label>
              <Textarea
                id="setRules"
                maxLength={2000}
                value={rulesText}
                onChange={(e) => setRulesText(e.target.value)}
              />
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div>
                  <Label htmlFor="setReqApproval">ต้องอนุมัติก่อนเข้าห้อง</Label>
                  <p className="text-xs text-gray-500">
                    ผู้เข้าร่วมใหม่จะติดสถานะรออนุมัติจนกว่า Host หรือ Staff จะกดยืนยัน
                  </p>
                </div>
                <Switch
                  id="setReqApproval"
                  checked={requireApproval}
                  onCheckedChange={setRequireApproval}
                />
              </div>

              {drawMode === "gift_number" && (
                <div className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                  <div>
                    <Label htmlFor="setRevealGiver">
                      แสดงชื่อเจ้าของของขวัญตอนเปิดเบอร์
                    </Label>
                    <p className="text-xs text-gray-500">
                      หากปิดไว้ ผู้จับจะเห็นเฉพาะหมายเลขของขวัญที่ได้ (ลุ้นชื่อเจ้าของหน้างาน)
                    </p>
                  </div>
                  <Switch
                    id="setRevealGiver"
                    checked={revealGiverOnGiftNumber}
                    onCheckedChange={setRevealGiverOnGiftNumber}
                  />
                </div>
              )}
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={isPending}
              style={{ backgroundColor: theme.primary }}
              className="w-full sm:w-auto"
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              บันทึกการตั้งค่าทั้งหมด
            </Button>
          </CardContent>
        </Card>
      </form>

      {/* 3. Event Staff Roster */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="h-5 w-5 text-blue-600" />
                ทีมงานประจำห้อง (Event Staff: {staffMembers.length} คน)
              </CardTitle>
              <CardDescription>
                ทีมงานสามารถอนุมัติคนเข้าห้อง เตะผู้เข้าร่วม เช็กอินของขวัญ ล็อกห้อง และสุ่มโค้ดใหม่ได้ (ไม่สามารถลบห้องได้)
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/events/${event.id}/manage`}>+ แต่งตั้งจากรายชื่อสมาชิก</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {staffMembers.length === 0 ? (
            <p className="text-sm text-gray-500">
              ยังไม่ได้แต่งตั้ง Event Staff — ไปที่หน้า &ldquo;จัดการสมาชิก&rdquo; เพื่อกดตั้งสมาชิกในห้องเป็น Staff
            </p>
          ) : (
            <div className="space-y-2">
              {staffMembers.map((staff) => (
                <div
                  key={staff.id}
                  className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={staff.avatar_url ?? undefined} alt={staff.display_name} />
                      <AvatarFallback>
                        {staff.display_name.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm font-semibold text-gray-900">
                      {staff.display_name}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                    disabled={isPending}
                    onClick={() => handleDemoteStaff(staff.id, staff.display_name)}
                  >
                    <ShieldOff className="h-3.5 w-3.5" />
                    ถอดถอน
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Danger Zone (Host Only) */}
      <Card className="border-red-200 bg-red-50/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-red-700">
            <Trash2 className="h-5 w-5" />
            ลบห้องจับสลาก (Danger Zone)
          </CardTitle>
          <CardDescription className="text-red-700/80">
            การลบห้องจะลบรายชื่อสมาชิก ผลจับสลาก และรูปภาพของห้องนี้อย่างถาวร ไม่สามารถกู้คืนได้
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-gray-700">
            พิมพ์ชื่อห้อง <strong className="font-mono text-red-700">{event.title}</strong>{" "}
            เพื่อยืนยันการลบ:
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder={event.title}
              className="bg-white"
            />
            <Button
              type="button"
              variant="destructive"
              disabled={isPending || deleteConfirm.trim() !== event.title.trim()}
              onClick={handleDeleteEvent}
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              ยืนยันลบห้องถาวร
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
