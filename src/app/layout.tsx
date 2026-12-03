import type { Metadata, Viewport } from "next";
import { auth } from "@/lib/auth/auth";
import { SessionProvider } from "@/components/providers/session-provider";
import { AppNavbar } from "@/components/layout/app-navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "GiftDrawNY — ระบบจับสลากของขวัญปีใหม่ Multi-Tenant",
  description:
    "สร้างห้องจับสลากของขวัญปีใหม่แบบส่วนตัว แยกกลุ่มเด็ดขาด รองรับทั้ง Secret Santa และจับเบอร์ของขวัญ ปลอดภัยด้วย Row Level Security",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#e11d48",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <html lang="th">
      <body className="min-h-screen antialiased">
        <SessionProvider session={session}>
          <AppNavbar />
          <main>{children}</main>
        </SessionProvider>
      </body>
    </html>
  );
}
