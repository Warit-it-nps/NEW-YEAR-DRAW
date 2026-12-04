import type { Metadata, Viewport } from "next";
import { auth } from "@/lib/auth/auth";
import { SessionProvider } from "@/components/providers/session-provider";
import { AppNavbar } from "@/components/layout/app-navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "GiftDrawNY — จับสลากของขวัญปีใหม่",
  description: "สร้างห้องและร่วมจับสลากของขวัญปีใหม่กับเพื่อนและทีมงาน",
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
