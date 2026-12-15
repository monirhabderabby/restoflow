"use client";

import { Building2, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/api";
import { useMe } from "@/features/auth/hooks";
import { useQueryClient } from "@tanstack/react-query";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const { data, isError, isLoading } = useMe();
  const user = data?.user;

  useEffect(() => {
    if (isError || (user && user.role !== "SUPER_ADMIN"))
      router.replace("/login");
  }, [isError, user, router]);

  async function onLogout() {
    await logout().catch(() => undefined);
    qc.clear();
    router.replace("/login");
  }

  if (isLoading || !user)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <BrandMark className="animate-pulse" />
      </div>
    );

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 items-center justify-between bg-sidebar p-4 text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-60 md:flex-col md:items-stretch md:justify-start md:p-5">
        <BrandMark className="md:mb-8" />
        <nav className="hidden flex-1 md:block">
          <Link
            href="/tenants"
            className="flex items-center gap-2 rounded-lg border-l-[3px] border-saffron bg-sidebar-accent px-3 py-2 text-sm font-medium"
          >
            <Building2 className="size-4" /> Tenants
          </Link>
        </nav>
        <div className="flex items-center gap-3 md:flex-col md:items-stretch md:gap-2">
          <p className="truncate text-xs text-sidebar-foreground/70">
            {user.email}
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
            onClick={onLogout}
          >
            <LogOut className="size-4" /> Sign out
          </Button>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
