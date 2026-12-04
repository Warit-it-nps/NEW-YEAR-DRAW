import Link from "next/link";
import { Gift } from "lucide-react";
import { auth } from "@/lib/auth/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { RoomCodeForm } from "@/components/room-code-form";

export default async function HomePage() {
  const session = await auth();

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl flex-col justify-center px-4 py-12">
      <section className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
          <Gift className="h-7 w-7" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
          จับสลากของขวัญปีใหม่
        </h1>
        <p className="mt-2 text-sm text-gray-500 sm:text-base">
          กรอกรหัสห้อง 6 หลัก หรือสร้างห้องใหม่ให้กลุ่มของคุณ
        </p>

        <Card className="mt-7 border-rose-100 bg-white/95 shadow-md">
          <CardContent className="space-y-5 p-5 sm:p-6">
            <RoomCodeForm />

            <div className="flex items-center gap-3 text-xs text-gray-400">
              <div className="h-px flex-1 bg-gray-200" />
              <span>หรือ</span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            {session?.user ? (
              <Button size="lg" asChild className="w-full">
                <Link href="/dashboard">
                  <Gift className="h-4 w-4" />
                  ห้องของฉัน
                </Link>
              </Button>
            ) : (
              <Button size="lg" asChild className="w-full">
                <Link href="/login">
                  <Gift className="h-4 w-4" />
                  เข้าสู่ระบบเพื่อสร้างห้อง
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
