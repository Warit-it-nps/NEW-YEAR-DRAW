"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Gift,
  Hash,
  Loader2,
  Palette,
  PartyPopper,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { createEventAction } from "@/actions/events";
import { DEFAULT_THEME, THEME_PRESETS } from "@/lib/theme";
import type { DrawMode, ParticipationType, ThemeConfig } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

interface CreateEventFormProps {
  defaultHostName: string;
}

export function CreateEventForm({ defaultHostName }: CreateEventFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [drawMode, setDrawMode] = useState<DrawMode>("secret_santa");
  const [budgetText, setBudgetText] = useState("ไม่ต่ำกว่า 300 บาท");
  const [eventDate, setEventDate] = useState("");
  const [rulesText, setRulesText] = useState("");
  const [requireApproval, setRequireApproval] = useState(false);

  const [hostDisplayName, setHostDisplayName] = useState(defaultHostName);
  const [hostParticipationType, setHostParticipationType] =
    useState<ParticipationType>("exchange");
  const [hostWishNote, setHostWishNote] = useState("");

  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEME);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await createEventAction({
        title,
        description,
        drawMode,
        budgetText,
        rulesText,
        eventDate: eventDate || null,
        requireApproval,
        themeConfig: theme,
        hostDisplayName,
        hostParticipationType,
        hostWishNote,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? "ไม่สามารถสร้างห้องได้");
        return;
      }

      router.push(`/events/${res.data.eventId}`);
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {/* 1. Basic Info & Draw Mode */}
      <Card>
        <CardHeader>
          <CardTitle>1. ข้อมูลกิจกรรม & รูปแบบการจับสลาก</CardTitle>
          <CardDescription>
            สร้างห้องส่วนตัวเฉพาะกลุ่ม (จะได้รับ Invite Link และรหัส 6 หลักอัตโนมัติ)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="title">ชื่อกิจกรรม / ชื่อกลุ่ม *</Label>
            <Input
              id="title"
              required
              minLength={2}
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น ปาร์ตี้ปีใหม่ทีม Product 2026"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">คำอธิบายสั้นๆ</Label>
            <Input
              id="description"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น งานเลี้ยงฉลองปีใหม่ พร้อมจับสลากแลกของขวัญ"
            />
          </div>

          <div className="space-y-2">
            <Label>โหมดการจับสลาก *</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDrawMode("secret_santa")}
                className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${
                  drawMode === "secret_santa"
                    ? "border-rose-500 bg-rose-50/60"
                    : "border-gray-200 bg-white hover:border-gray-300"
                }`}
              >
                <Gift className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <p className="text-sm font-bold text-gray-900">
                    Secret Santa (จับคู่คน)
                  </p>
                  <p className="mt-0.5 text-xs text-gray-600">
                    จับชื่อเพื่อนที่จะซื้อของขวัญให้ เห็นคำใบ้/ความชอบ การันตีไม่ได้ตัวเอง
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDrawMode("gift_number")}
                className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${
                  drawMode === "gift_number"
                    ? "border-rose-500 bg-rose-50/60"
                    : "border-gray-200 bg-white hover:border-gray-300"
                }`}
              >
                <Hash className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p className="text-sm font-bold text-gray-900">
                    จับเบอร์ของขวัญ (1..N)
                  </p>
                  <p className="mt-0.5 text-xs text-gray-600">
                    ห่อของขวัญติดหมายเลขแล้วกดสุ่มจับเบอร์ การันตีไม่ได้ของขวัญตัวเอง
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="budgetText">งบประมาณของขวัญ</Label>
              <Input
                id="budgetText"
                maxLength={100}
                value={budgetText}
                onChange={(e) => setBudgetText(e.target.value)}
                placeholder="เช่น 300 - 500 บาท"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eventDate">วันเวลานัดจัดงาน (ไม่บังคับ)</Label>
              <Input
                id="eventDate"
                type="datetime-local"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rulesText">กติกาประจำกลุ่ม</Label>
            <Textarea
              id="rulesText"
              maxLength={2000}
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
              placeholder="เช่น ห้ามซื้อของกินหมดอายุเร็ว, ห่อกระดาษให้มิดชิด, ธีมแต่งกายสีแดง-ทอง..."
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50/70 p-4">
            <div className="space-y-0.5">
              <Label htmlFor="requireApproval" className="flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-rose-600" />
                ต้องอนุมัติก่อนเข้าห้อง (Require Approval)
              </Label>
              <p className="text-xs text-gray-500">
                เมื่อเปิดใช้ Host หรือ Event Staff ต้องกดอนุมัติผู้เข้าร่วมใหม่ก่อนจึงจะเห็นรายชื่อและร่วมจับสลากได้
              </p>
            </div>
            <Switch
              id="requireApproval"
              checked={requireApproval}
              onCheckedChange={setRequireApproval}
            />
          </div>
        </CardContent>
      </Card>

      {/* 2. Dynamic Theme Picker + Live Preview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-rose-600" />
            2. สีธีมประจำห้อง (Dynamic Theme)
          </CardTitle>
          <CardDescription>
            เลือกธีมสำเร็จรูปหรือปรับสีเองได้ (สามารถอัปโหลดโลโก้และแบนเนอร์เพิ่มเติมหลังสร้างห้อง)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {THEME_PRESETS.map((preset) => {
              const active = theme.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setTheme(preset.config)}
                  className={`flex items-center gap-2.5 rounded-xl border-2 p-2.5 text-left text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? "border-gray-900 bg-gray-50"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <span
                    className="h-6 w-6 shrink-0 rounded-lg border border-black/10"
                    style={{
                      background: `linear-gradient(135deg, ${preset.config.primary} 50%, ${preset.config.secondary} 50%)`,
                    }}
                  />
                  <span className="truncate text-gray-800">{preset.name}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="primaryColor" className="text-xs">สีหลัก</Label>
              <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5">
                <input
                  id="primaryColor"
                  type="color"
                  value={theme.primary}
                  onChange={(e) =>
                    setTheme({ ...theme, preset: "custom", primary: e.target.value })
                  }
                  className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent"
                />
                <span className="font-mono text-xs uppercase text-gray-600">
                  {theme.primary}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="secondaryColor" className="text-xs">สีรอง</Label>
              <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5">
                <input
                  id="secondaryColor"
                  type="color"
                  value={theme.secondary}
                  onChange={(e) =>
                    setTheme({ ...theme, preset: "custom", secondary: e.target.value })
                  }
                  className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent"
                />
                <span className="font-mono text-xs uppercase text-gray-600">
                  {theme.secondary}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="bgColor" className="text-xs">สีพื้นหลัง</Label>
              <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5">
                <input
                  id="bgColor"
                  type="color"
                  value={theme.background}
                  onChange={(e) =>
                    setTheme({ ...theme, preset: "custom", background: e.target.value })
                  }
                  className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent"
                />
                <span className="font-mono text-xs uppercase text-gray-600">
                  {theme.background}
                </span>
              </div>
            </div>
          </div>

          {/* Live Mini Preview */}
          <div
            className="overflow-hidden rounded-2xl border border-gray-200 p-4 transition-colors"
            style={{ backgroundColor: theme.background, color: theme.text }}
          >
            <div
              className="rounded-xl p-4 text-white shadow-xs"
              style={{
                background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
              }}
            >
              <p className="text-[11px] font-medium uppercase tracking-wider opacity-90">
                ตัวอย่างธีมหน้าห้อง
              </p>
              <p className="mt-1 text-lg font-extrabold">
                {title.trim() || "ปาร์ตี้จับสลากปีใหม่ 2026"}
              </p>
              {budgetText && (
                <p className="mt-1 text-xs opacity-95">งบประมาณ: {budgetText}</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. Host's Own Participation */}
      <Card>
        <CardHeader>
          <CardTitle>3. ข้อมูลของคุณ (Host) ในห้องนี้</CardTitle>
          <CardDescription>
            เลือกว่าคุณต้องการร่วมจับของขวัญด้วย หรือเป็นผู้จัดงานอย่างเดียว
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="hostDisplayName">ชื่อเล่นที่แสดงในห้อง *</Label>
            <Input
              id="hostDisplayName"
              required
              maxLength={60}
              value={hostDisplayName}
              onChange={(e) => setHostDisplayName(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setHostParticipationType("exchange")}
              className={`flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                hostParticipationType === "exchange"
                  ? "border-rose-500 bg-rose-50/60"
                  : "border-gray-200 bg-white"
              }`}
            >
              <Gift className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="text-sm font-bold text-gray-900">ร่วมจับสลากของขวัญ</p>
                <p className="text-xs text-gray-500">รวมชื่อฉันเข้าวงจับสลากด้วย</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setHostParticipationType("attend_only")}
              className={`flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                hostParticipationType === "attend_only"
                  ? "border-rose-500 bg-rose-50/60"
                  : "border-gray-200 bg-white"
              }`}
            >
              <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-purple-600" />
              <div>
                <p className="text-sm font-bold text-gray-900">
                  จัดงาน / เข้าร่วมอย่างเดียว
                </p>
                <p className="text-xs text-gray-500">ไม่ร่วมจับของขวัญในวง</p>
              </div>
            </button>
          </div>

          {hostParticipationType === "exchange" && (
            <div className="space-y-1.5">
              <Label htmlFor="hostWishNote">คำใบ้ของขวัญที่ชอบ / สิ่งที่แพ้ (ไม่บังคับ)</Label>
              <Input
                id="hostWishNote"
                maxLength={300}
                value={hostWishNote}
                onChange={(e) => setHostWishNote(e.target.value)}
                placeholder="เช่น ชอบของแต่งโต๊ะทำงาน ไม่ทานถั่ว"
              />
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => router.back()}
          disabled={isPending}
        >
          ยกเลิก
        </Button>
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          style={{ backgroundColor: theme.primary }}
        >
          {isPending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Sparkles className="h-5 w-5" />
          )}
          สร้างห้องจับสลากเลย
        </Button>
      </div>
    </form>
  );
}
