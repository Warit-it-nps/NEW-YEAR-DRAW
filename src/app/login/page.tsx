import Link from "next/link";
import { Gift, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginButtons } from "@/components/auth/login-buttons";
import { sanitizeCallbackUrl } from "@/lib/utils";

const ERROR_MESSAGES: Record<string, string> = {
  AccountBanned: "บัญชีของคุณถูกระงับการใช้งาน",
  OAuthSyncFailed: "ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาลองใหม่",
  OAuthAccountNotLinked: "อีเมลนี้เชื่อมต่อกับบัญชีอื่นแล้ว กรุณาใช้วิธีเดิม",
  Configuration: "ตั้งค่าการเข้าสู่ระบบไม่สมบูรณ์",
  OAuthSignin: "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่",
  OAuthCallback: "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่",
  OAuthCallbackError: "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่",
  AccessDenied: "ยกเลิกการเข้าสู่ระบบ",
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
          <CardTitle className="text-2xl">เข้าสู่ระบบ</CardTitle>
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

          <div className="text-center">
            <Link
              href="/"
              className="text-xs font-medium text-gray-500 hover:text-gray-900"
            >
              ← กลับหน้าแรก
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
