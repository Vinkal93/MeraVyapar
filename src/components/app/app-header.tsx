"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bell,
  CheckCheck,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User,
} from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import type { SearchResultGroup } from "@/lib/dashboard-service";
import { CustomAvatar } from "@/components/ui/primitives";
import { CustomModal } from "@/components/ui/custom-modal";
import { firebaseAuth } from "@/lib/firebase-client";
import { clearAllTenantSnapshots } from "./live-sync-provider";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  is_read: number;
  created_at: string;
}

export function AppHeader({
  session,
  onOpenMobileMenu,
}: {
  session: SessionContext;
  onOpenMobileMenu: () => void;
}) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchGroups, setSearchGroups] = useState<SearchResultGroup[]>([]);
  const [searching, setSearching] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [profileOpen, setProfileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("mv_theme");
    const isDark = saved === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    const id = requestAnimationFrame(() => setDarkMode(isDark));
    return () => cancelAnimationFrame(id);
  }, []);

  function toggleDarkMode() {
    const next = !darkMode;
    setDarkMode(next);
    const theme = next ? "dark" : "light";
    localStorage.setItem("mv_theme", theme);
    document.documentElement.classList.toggle("dark", next);
    fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "user_preferences", data: { theme } }),
    }).catch(() => {});
  }

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) return;
      const data = (await res.json()) as {
        items: NotificationItem[];
        unreadCount: number;
      };
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch {
      // keep silent in header
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/notifications")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items: NotificationItem[]; unreadCount: number } | null) => {
        if (!active || !data) return;
        setNotifications(data.items);
        setUnreadCount(data.unreadCount);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Outside click for popovers
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    return () => window.removeEventListener("mousedown", onMouseDown);
  }, []);

  // Search query debounce
  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = (await res.json()) as { groups: SearchResultGroup[] };
          setSearchGroups(data.groups);
        }
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen]);

  async function markNotificationRead(id?: string, markAll = false) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(markAll ? { markAll: true } : { id }),
    });
    fetchNotifications();
  }

  async function handleLogout() {
    clearAllTenantSnapshots();
    await signOut(firebaseAuth).catch(() => {});
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#EAECF0] bg-white/95 backdrop-blur-sm px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
        {/* Left: Mobile Menu + Global Search */}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#EAECF0] bg-white text-[#172033] lg:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex h-10 min-w-0 flex-1 max-w-[380px] items-center justify-between gap-2 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-left text-[13px] text-[#98A2B3] transition-colors hover:border-[#D0D5DD] hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-4 w-4 shrink-0 text-[#667085] dark:text-slate-400" aria-hidden="true" />
              <span className="truncate">
                Search anything... (e.g. sales, product, customer)
              </span>
            </span>
            <kbd className="hidden sm:inline-flex shrink-0 items-center rounded-md border border-[#EAECF0] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#667085] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
              Ctrl + K
            </kbd>
          </button>
        </div>

        {/* Right: Theme Toggle + Notifications + User Profile */}
        <div className="flex items-center gap-2.5">
          {/* Dark Mode Toggle */}
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#EAECF0] bg-white text-[#172033] hover:bg-[#F7F8FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            {darkMode ? (
              <Sun className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {/* Notification Bell */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              aria-expanded={notifOpen}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#EAECF0] bg-white text-[#172033] hover:bg-[#F7F8FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-2xl border border-[#EAECF0] bg-white shadow-[0_16px_40px_rgba(23,32,51,0.14)]"
                >
                  <div className="flex items-center justify-between border-b border-[#EAECF0] px-4 py-3">
                    <p className="text-[13px] font-bold text-[#172033]">
                      Notifications
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(undefined, true)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3478F6] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-[#EAECF0]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-center text-[12px] text-[#667085]">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className={`block w-full px-4 py-3 text-left transition-colors hover:bg-[#F7F8FA] cursor-pointer ${
                            n.is_read === 0 ? "bg-[#EFF6FF]/45" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[12px] font-semibold text-[#172033]">
                              {n.title}
                            </p>
                            {n.is_read === 0 && (
                              <span className="h-2 w-2 rounded-full bg-[#3478F6]" />
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#667085]">
                            {n.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Profile Dropdown */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-expanded={profileOpen}
              className="flex items-center gap-2 rounded-xl border border-[#EAECF0] bg-white py-1 pl-1.5 pr-2.5 hover:bg-[#F7F8FA] dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer"
            >
              <CustomAvatar name={session.user.name} size="sm" />
              <span className="hidden sm:inline text-[13px] font-semibold text-[#172033]">
                {session.user.name}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-[#EAECF0] bg-white p-1.5 shadow-[0_16px_40px_rgba(23,32,51,0.14)]"
                >
                  <div className="border-b border-[#EAECF0] px-2.5 py-2">
                    <p className="truncate text-[12px] font-bold text-[#172033]">
                      {session.user.name}
                    </p>
                    <p className="truncate text-[11px] text-[#667085]">
                      {session.activeBusiness.name}
                    </p>
                  </div>
                  <Link
                    href="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#172033] hover:bg-[#F7F8FA]"
                  >
                    <User className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                    My Profile
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#172033] hover:bg-[#F7F8FA]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                    Business Settings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold text-[#EF4444] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Logout
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* Command Palette Search Modal */}
      <CustomModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search Workspace"
        subtitle={session.activeBusiness.name}
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]"
            aria-hidden="true"
          />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (!val.trim()) setSearchGroups([]);
            }}
            placeholder="Type product name, SKU, customer, supplier, or invoice..."
            className="h-11 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-10 pr-4 text-[13px] text-[#172033] focus:border-[#3478F6] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto space-y-4">
          {searching && (
            <p className="text-center text-[12px] text-[#667085] py-4">
              Searching...
            </p>
          )}

          {!searching && searchQuery.trim() && searchGroups.length === 0 && (
            <p className="text-center text-[12px] text-[#667085] py-4">
              No matching records found for &ldquo;{searchQuery}&rdquo;.
            </p>
          )}

          {!searching &&
            searchGroups.map((group) => (
              <div key={group.category}>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">
                  {group.category}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setSearchOpen(false)}
                      className="block rounded-xl border border-[#EAECF0] bg-white px-3.5 py-2.5 transition-colors hover:bg-[#EFF6FF]/60"
                    >
                      <p className="text-[13px] font-semibold text-[#172033]">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#667085]">{item.subtitle}</p>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
        </div>
      </CustomModal>
    </>
  );
}
