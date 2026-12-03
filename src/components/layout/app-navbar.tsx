"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { Gift, LogOut, Shield, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

export function AppNavbar() {
  const { data: session, status } = useSession();
  const user = session?.user;

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <Link
          href={user ? "/dashboard" : "/"}
          className="flex items-center gap-2.5 font-bold text-gray-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
            <Gift className="h-5 w-5" />
          </span>
          <span className="text-base tracking-tight sm:text-lg">
            GiftDraw<span className="text-rose-600">NY</span>
          </span>
        </Link>

        <nav className="flex items-center gap-2">
          {status === "loading" ? (
            <div className="h-9 w-24 animate-pulse rounded-xl bg-gray-100" />
          ) : user ? (
            <>
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/dashboard">
                  <LayoutDashboard className="h-4 w-4" />
                  ห้องของฉัน
                </Link>
              </Button>

              {user.globalRole === "global_admin" && (
                <Button variant="secondary" size="sm" asChild>
                  <Link href="/admin">
                    <Shield className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Admin</span>
                  </Link>
                </Button>
              )}

              <div className="flex items-center gap-2 pl-1">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={user.image ?? undefined} alt={user.name ?? "User"} />
                  <AvatarFallback>
                    {(user.name ?? "U").slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden max-w-[130px] flex-col md:flex">
                  <span className="truncate text-xs font-semibold text-gray-800">
                    {user.name ?? "ผู้ใช้งาน"}
                  </span>
                  {user.globalRole === "global_admin" && (
                    <Badge variant="secondary" className="w-fit px-1.5 py-0 text-[10px]">
                      Super Admin
                    </Badge>
                  )}
                </div>
              </div>

              <Button
                variant="outline"
                size="icon"
                onClick={() => signOut({ callbackUrl: "/" })}
                aria-label="ออกจากระบบ"
                title="ออกจากระบบ"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button size="sm" asChild>
              <Link href="/login">เข้าสู่ระบบ</Link>
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}
