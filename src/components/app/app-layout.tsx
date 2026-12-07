"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import type { SubscriptionState } from "@/lib/billing-service";
import { PlanSelectionModal } from "@/components/billing/plan-selection-modal";
import { GlobalAnnouncements } from "@/components/global-announcements";
import { ToastProvider } from "@/components/ui/custom-modal";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";
import { LiveSyncProvider } from "./live-sync-provider";

export function AppLayout({
  session,
  subscription,
  children,
}: {
  session: SessionContext;
  subscription: SubscriptionState;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(
    subscription.needsPlanSelection
  );

  useEffect(() => {
    const onOpenPlans = () => setPlanModalOpen(true);
    window.addEventListener("mv:open-plans", onOpenPlans);
    return () => window.removeEventListener("mv:open-plans", onOpenPlans);
  }, []);

  return (
    <ToastProvider>
      <LiveSyncProvider
        businessId={session.activeBusiness.id}
        userEmail={session.user.email}
      >
        <div className="min-h-screen flex bg-[#F7F8FA] text-[#172033]">
        <AppSidebar
          session={session}
          subscription={subscription}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <GlobalAnnouncements scope="app" />
          <AppHeader
            session={session}
            onOpenMobileMenu={() => setMobileOpen(true)}
          />
          {subscription.status === "trialing" && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-50 px-4 py-2 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200 sm:px-6">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Free Trial: <strong>{subscription.trialDaysRemaining}</strong>{" "}
                day(s) remaining
              </span>
              <Link
                href="/plans"
                className="rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                Upgrade Plan
              </Link>
            </div>
          )}
          <main className="flex-1 min-w-0">
            <motion.div
              key={pathname}
              initial={prefersReducedMotion ? false : { opacity: 0.96 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.12, ease: "easeOut" }}
            >
              {children}
            </motion.div>
          </main>
        </div>
      </div>

      <PlanSelectionModal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        subscription={subscription}
        businessName={session.activeBusiness.name}
        userEmail={session.user.email}
        userName={session.user.name}
        forceSelection={subscription.needsPlanSelection}
      />
      </LiveSyncProvider>
    </ToastProvider>
  );
}
