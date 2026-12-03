import Link from "next/link";
import { Gift, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center px-4 py-12">
      <Card className="w-full text-center shadow-md">
        <CardContent className="space-y-4 p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <Gift className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-gray-900">ไม่พบหน้าที่ต้องการ</h1>
          <p className="text-sm text-gray-500">
            ลิงก์นี้อาจไม่ถูกต้อง ถูกเปลี่ยนรหัสห้องแล้ว หรือคุณไม่มีสิทธิ์เข้าถึง
          </p>
          <Button asChild className="w-full">
            <Link href="/">
              <Home className="h-4 w-4" />
              กลับหน้าแรก
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
