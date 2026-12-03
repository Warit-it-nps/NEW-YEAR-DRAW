import Link from "next/link";
import { Gift, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginButtons } from "@/components/auth/login-buttons";
import { sanitizeCallbackUrl } from "@/lib/utils";

const ERROR_MESSAGES: Record<string, string> = {
  AccountBanned: "บัญชีของคุณถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ",
  OAuthSyncFailed: "ไม่สามารถเชื่อมต่อข้อมูลบัญชีกับฐานข้อมูลได้ กรุณาตรวจสอบค่า Supabase ใน .env.local และตรวจสอบว่ารัน schema.sql แล้ว",
  OAuthAccountNotLinked: "อีเมลนี้ถูกเชื่อมต่อกับผู้ให้บริการอื่นแล้ว กรุณาใช้วิธีเดิมในการเข้าสู่ระบบ",
  Configuration: "ตั้งค่าการเข้าสู่ระบบไม่สมบูรณ์ (ตรวจสอบ AUTH_SECRET, AUTH_GOOGLE_ID/SECRET หรือ AUTH_LINE_ID/SECRET ใน .env.local แล้วรีสตาร์ตเซิร์ฟเวอร์)",
  OAuthSignin: "ไม่สามารถเริ่มเชื่อมต่อกับผู้ให้บริการ OAuth ได้ กรุณาตรวจสอบ Client ID / Secret",
  OAuthCallback: "Callback จากผู้ให้บริการไม่สำเร็จ กรุณาตรวจสอบ Authorized Redirect URI",
  OAuthCallbackError: "Callback จากผู้ให้บริการไม่สำเร็จ กรุณาตรวจสอบ Authorized Redirect URI และ Client Secret",
  AccessDenied: "คุณยกเลิกการเข้าสู่ระบบหรือไม่ได้รับอนุญาตให้เข้าถึง",
  Default: "เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const params = await searchParams;
  const safeCallbackUrl = sanitizeCallbackUrl(params.callbackUrl, "/dashboard");
  const errorMessage = params.error
    ? ERROR_MESSAGES[params.error] ?? ERROR_MESSAGES.Default
    : null;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center px-4 py-10">
      <Card className="w-full border-gray-200/80 shadow-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <Gift className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl">เข้าสู่ระบบ GiftDrawNY</CardTitle>
          <CardDescription>
            ล็อกอินด้วย LINE หรือ Google เพื่อสร้างห้องหรือเข้าร่วมจับสลาก
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <LoginButtons callbackUrl={safeCallbackUrl} />

          <p className="text-center text-xs leading-relaxed text-gray-500">
            ข้อมูลในแต่ละห้องจะถูกแยกขาดจากกันด้วยระบบ Row Level Security (RLS)
            และจะไม่เปิดเผยอีเมลของคุณให้สมาชิกคนอื่นเห็น
          </p>

          <div className="text-center">
            <Link
              href="/"
              className="text-xs font-medium text-rose-600 hover:underline"
            >
              ← กลับหน้าแรก
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
