"use client";

import { useState, type ReactNode } from "react";
import type { SessionContext } from "@/lib/auth";
import { ToastProvider } from "@/components/ui/custom-modal";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";

export function AppLayout({
  session,
  children,
}: {
  session: SessionContext;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <ToastProvider>
      <div className="min-h-screen flex bg-[#F7F8FA] text-[#172033]">
        <AppSidebar
          session={session}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader
            session={session}
            onOpenMobileMenu={() => setMobileOpen(true)}
          />
          <main className="flex-1 min-w-0">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
