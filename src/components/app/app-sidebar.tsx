"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Boxes,
  Building2,
  ChevronDown,
  Crown,
  FileSpreadsheet,
  Home,
  Landmark,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Truck,
  User,
  Users,
  X,
} from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import {
  formatRoleLabel,
  hasPermission,
  type Permission,
} from "@/lib/permissions";
import { CustomAvatar, CustomTooltip } from "@/components/ui/primitives";
import { BrandLogo } from "@/components/brand-logo";
import { firebaseAuth } from "@/lib/firebase-client";

interface NavMenuItem {
  label: string;
  href: string;
  icon: typeof Home;
  permission: Permission;
}

const MENU_ITEMS: NavMenuItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: Home, permission: "dashboard:view" },
  { label: "Sales", href: "/sales", icon: ShoppingCart, permission: "sales:view" },
  { label: "Purchase", href: "/purchase", icon: ShoppingBag, permission: "purchase:view" },
  { label: "Inventory", href: "/inventory", icon: Boxes, permission: "inventory:view" },
  { label: "Customers", href: "/customers", icon: Users, permission: "customers:view" },
  { label: "Due & Defaulters", href: "/dues", icon: AlertTriangle, permission: "customers:view" },
  { label: "Suppliers", href: "/suppliers", icon: Truck, permission: "suppliers:view" },
  { label: "Accounts", href: "/accounts", icon: Landmark, permission: "accounts:view" },
  { label: "Transactions", href: "/transactions", icon: ArrowLeftRight, permission: "dashboard:view" },
  { label: "Reports", href: "/reports", icon: BarChart3, permission: "reports:view" },
  { label: "GST & Tax", href: "/gst-tax", icon: FileSpreadsheet, permission: "gst:view" },
  { label: "Company Admin", href: "/company", icon: Building2, permission: "company:view" },
  { label: "Settings", href: "/settings", icon: Settings, permission: "settings:manage" },
];

export function AppSidebar({
  session,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  session: SessionContext;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [accountOpen, setAccountOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(() =>
    pathname.startsWith("/inventory")
  );
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const visibleItems = MENU_ITEMS.filter((item) =>
    hasPermission(session.activeBusiness.role, item.permission)
  );

  useEffect(() => {
    setPendingHref(null);
    if (pathname.startsWith("/inventory")) {
      setInventoryOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    for (const item of visibleItems) {
      router.prefetch(item.href);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function handleLogout() {
    await signOut(firebaseAuth).catch(() => {});
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleSwitchBusiness(businessId: string) {
    if (businessId === session.activeBusiness.id || switching) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/auth/switch-business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId }),
      });
      if (res.ok) {
        setAccountOpen(false);
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  }

  const sidebarContent = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed;
    const activePath = pendingHref || pathname;
    return (
      <div className="flex h-full flex-col bg-white border-r border-[#EAECF0] dark:bg-slate-900 dark:border-slate-800">
        {/* Top Logo + Collapse */}
        <div className="shrink-0 p-3.5 pb-2">
          <div className="flex items-center justify-between gap-2 px-1">
            {!isCompact ? (
              <BrandLogo href="/dashboard" compact />
            ) : (
              <Link
                href="/dashboard"
                aria-label="Mera Vyapar Dashboard"
                className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] font-extrabold text-[#3478F6]"
              >
                MV
              </Link>
            )}

            {isMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F7F8FA] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              !isCompact && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Collapse sidebar"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033] cursor-pointer"
                >
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                </button>
              )
            )}
          </div>

          {isCompact && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="mt-2.5 mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033] cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {!isCompact && (
            <p className="mt-4 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">
              Main Menu
            </p>
          )}
        </div>

        {/* Scrollable Navigation */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pb-3">
          <nav aria-label="Main application navigation" className="space-y-1">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                activePath === item.href ||
                (item.href !== "/dashboard" && activePath.startsWith(item.href));
              const isInventory = item.href === "/inventory";

              const linkEl = isInventory && !isCompact ? (
                <div
                  key={item.href}
                  className={`flex items-center justify-between rounded-xl border transition-all duration-150 ${
                    isActive
                      ? "bg-[#F7F8FA] font-semibold text-[#172033] border-[#EAECF0] shadow-2xs dark:bg-slate-800/90 dark:text-white dark:border-slate-700"
                      : "border-transparent font-medium text-[#667085] hover:bg-[#F7F8FA]/70 hover:text-[#172033] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white"
                  }`}
                >
                  <Link
                    href={item.href}
                    prefetch
                    onClick={() => {
                      setPendingHref(item.href);
                      setInventoryOpen((prev) => !prev);
                      if (isMobile) onCloseMobile();
                    }}
                    className="flex flex-1 items-center gap-3 px-3 py-2.5 text-[13px] focus:outline-none active:scale-[0.98]"
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? "text-[#172033] dark:text-white"
                          : "text-[#667085] dark:text-slate-400"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                  <button
                    type="button"
                    aria-label="Toggle inventory submenu"
                    aria-expanded={inventoryOpen}
                    onClick={() => setInventoryOpen((prev) => !prev)}
                    className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg text-[#667085] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        inventoryOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  onClick={() => {
                    setPendingHref(item.href);
                    if (isMobile) onCloseMobile();
                  }}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[13px] transition-all duration-150 active:scale-[0.98] focus:outline-none ${
                    isCompact ? "justify-center px-0" : ""
                  } ${
                    isActive
                      ? "bg-[#F7F8FA] font-semibold text-[#172033] border-[#EAECF0] shadow-2xs dark:bg-slate-800/90 dark:text-white dark:border-slate-700"
                      : "border-transparent font-medium text-[#667085] hover:bg-[#F7F8FA]/70 hover:text-[#172033] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? "text-[#172033] dark:text-white"
                        : "text-[#667085] dark:text-slate-400"
                    }`}
                    aria-hidden="true"
                  />
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </Link>
              );

              return isCompact ? (
                <CustomTooltip key={item.href} label={item.label}>
                  {linkEl}
                </CustomTooltip>
              ) : (
                <div key={item.href}>
                  {linkEl}
                  {isInventory && (
                    <AnimatePresence initial={false}>
                      {inventoryOpen && (
                        <motion.div
                          initial={prefersReducedMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                          transition={{ duration: 0.16, ease: "easeOut" }}
                          className="overflow-hidden"
                        >
                          <div className="ml-6 mt-1 space-y-0.5 border-l border-[#EAECF0] dark:border-slate-800 pl-3">
                            {[
                              { label: "Stock Items", href: "/inventory" },
                              { label: "Stock Groups", href: "/inventory?tab=groups" },
                              { label: "Units", href: "/inventory?tab=units" },
                            ].map((sub) => (
                              <Link
                                key={sub.href}
                                href={sub.href}
                                prefetch
                                onClick={() => {
                                  setPendingHref("/inventory");
                                  if (isMobile) onCloseMobile();
                                }}
                                className="block rounded-lg px-2 py-1.5 text-[12px] font-medium text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white transition-colors"
                              >
                                {sub.label}
                              </Link>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Account & Pro Upgrade */}
        <div className="shrink-0 p-3.5 space-y-3 border-t border-[#EAECF0] dark:border-slate-800">
          {!isCompact && (
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">
              Account
            </p>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setAccountOpen((prev) => !prev)}
              aria-expanded={accountOpen}
              className={`flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-[#F7F8FA] cursor-pointer ${
                isCompact ? "justify-center" : ""
              }`}
            >
              <CustomAvatar name={session.user.name} size="sm" />
              {!isCompact && (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[#172033]">
                      {session.user.name}
                    </p>
                    <p className="truncate text-[11px] text-[#667085]">
                      {formatRoleLabel(session.activeBusiness.role)}
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#667085] transition-transform ${
                      accountOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </>
              )}
            </button>

            <AnimatePresence>
              {accountOpen && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  className="absolute bottom-full left-0 z-40 mb-2 w-56 rounded-xl border border-[#EAECF0] bg-white p-1.5 shadow-[0_12px_32px_rgba(23,32,51,0.14)]"
                >
                  <Link
                    href="/profile"
                    onClick={() => {
                      setAccountOpen(false);
                      if (isMobile) onCloseMobile();
                    }}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#172033] hover:bg-[#F7F8FA]"
                  >
                    <User className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                    <span>My Profile</span>
                  </Link>

                  {hasPermission(session.activeBusiness.role, "settings:manage") && (
                    <Link
                      href="/settings"
                      onClick={() => {
                        setAccountOpen(false);
                        if (isMobile) onCloseMobile();
                      }}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#172033] hover:bg-[#F7F8FA]"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                      <span>Business Settings</span>
                    </Link>
                  )}

                  {session.businesses.length > 1 && (
                    <div className="my-1 border-t border-[#EAECF0] pt-1">
                      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#98A2B3]">
                        Switch Business
                      </p>
                      {session.businesses.map((biz) => (
                        <button
                          key={biz.id}
                          type="button"
                          disabled={switching}
                          onClick={() => handleSwitchBusiness(biz.id)}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] cursor-pointer ${
                            biz.id === session.activeBusiness.id
                              ? "bg-[#EFF6FF] font-semibold text-[#3478F6]"
                              : "text-[#172033] hover:bg-[#F7F8FA]"
                          }`}
                        >
                          <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{biz.name}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-1 border-t border-[#EAECF0] pt-1">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold text-[#EF4444] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Logout</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Pro Upgrade Card (only for Free plan) */}
          {!isCompact && session.activeBusiness.plan === "free" && (
            <div className="rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] p-3.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF7ED] text-[#F59E0B]">
                <Crown className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-2 text-[13px] font-bold text-[#172033]">
                Upgrade to Pro
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#667085]">
                Unlock advanced features for your business.
              </p>
              <Link
                href="/settings?tab=billing"
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#172033] px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#24314D]"
              >
                <span>Upgrade Now</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? "w-[72px]" : "w-[228px]"
        }`}
      >
        <div
          className={`fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ${
            collapsed ? "w-[72px]" : "w-[228px]"
          }`}
        >
          {sidebarContent(false)}
        </div>
      </aside>

      {/* Mobile Slide-in Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-[#172033]/35 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={prefersReducedMotion ? { x: 0 } : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? { x: 0 } : { x: "-100%" }}
              transition={{ duration: 0.2 }}
              className="relative z-10 h-full w-[260px]"
            >
              {sidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
