import Link from "next/link";
import { Gift, Lock, Palette, Shuffle, ShieldCheck } from "lucide-react";
import { auth } from "@/lib/auth/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RoomCodeForm } from "@/components/room-code-form";

const FEATURES = [
  {
    icon: Lock,
    title: "แยกห้อง 100% (Invite-Only)",
    description:
      "ไม่มีหน้าค้นหาห้องสาธารณะ เข้าได้เฉพาะผู้มีลิงก์เชิญหรือรหัส 6 หลัก พร้อมระบบล็อกห้องและสุ่มรหัสใหม่",
  },
  {
    icon: Palette,
    title: "Dynamic Theme ตามแต่ละกลุ่ม",
    description:
      "ตั้งชื่อกิจกรรม โลโก้ แบนเนอร์ สีธีม งบประมาณ และกติกาประจำห้อง หน้าเว็บเปลี่ยนสีตามห้องทันที",
  },
  {
    icon: Shuffle,
    title: "Derangement 100% ไม่มีซ้ำ",
    description:
      "รองรับทั้ง Secret Santa และจับเบอร์ของขวัญ การันตีไม่มีใครจับได้ตัวเอง และป้องกันกดชนกันพร้อมกัน",
  },
  {
    icon: ShieldCheck,
    title: "รองรับผู้เข้าร่วมไม่จับสลาก",
    description:
      "เพื่อนที่มาร่วมงานปาร์ตี้แต่ไม่จับของขวัญสามารถเข้าห้องร่วมดูธีมและกติกาได้โดยไม่ปะปนในวงจับสลาก",
  },
];

export default async function HomePage() {
  const session = await auth();

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:py-16">
      {/* Hero Section */}
      <section className="mx-auto max-w-2xl text-center">
        <Badge variant="secondary" className="mb-4 px-3 py-1 text-xs">
          Multi-Tenant New Year Gift Exchange
        </Badge>
        <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">
          จับสลากของขวัญปีใหม่
          <span className="mt-1 block text-rose-600">ส่วนตัว ยุติธรรม ไม่ซ้ำตัวเอง</span>
        </h1>
        <p className="mt-4 text-base leading-relaxed text-gray-600 sm:text-lg">
          สร้างห้องจับสลากให้ทีม ออฟฟิศ หรือแก๊งเพื่อน แยกข้อมูลแต่ละกลุ่มเด็ดขาด
          เข้าสู่ระบบง่ายด้วย LINE และ Google
        </p>

        {/* Quick Join Box */}
        <Card className="mt-8 border-rose-100 bg-white/95 shadow-md">
          <CardContent className="p-5 sm:p-6">
            <p className="mb-3 text-left text-sm font-semibold text-gray-700">
              มีรหัสห้องจากเพื่อนแล้วใช่ไหม?
            </p>
            <RoomCodeForm />

            <div className="my-5 flex items-center gap-3 text-xs text-gray-400">
              <div className="h-px flex-1 bg-gray-200" />
              <span>หรือเริ่มสร้างห้องของกลุ่มคุณเอง</span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              {session?.user ? (
                <Button size="lg" asChild className="w-full sm:w-auto">
                  <Link href="/dashboard">
                    <Gift className="h-4 w-4" />
                    ไปที่ห้องของฉัน (Dashboard)
                  </Link>
                </Button>
              ) : (
                <Button size="lg" asChild className="w-full sm:w-auto">
                  <Link href="/login">
                    <Gift className="h-4 w-4" />
                    เข้าสู่ระบบด้วย LINE / Google เพื่อสร้างห้อง
                  </Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Feature Grid */}
      <section className="mt-14 grid gap-4 sm:grid-cols-2">
        {FEATURES.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} className="border-gray-200/70">
              <CardContent className="flex items-start gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">{item.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-gray-600">
                    {item.description}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>
    </div>
  );
}
