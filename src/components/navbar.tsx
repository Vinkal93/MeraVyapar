"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Menu, Moon, Sun, X } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { BrandLogo } from "./brand-logo";
import { GlobalAnnouncements } from "./global-announcements";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const prefersReducedMotion = useReducedMotion();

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
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  return (
    <>
      <GlobalAnnouncements scope="public" />
      <header
      className={`sticky top-0 z-50 w-full transition-colors duration-200 ${
        scrolled
          ? "bg-white/92 backdrop-blur-md border-b border-[#E8ECF4] shadow-[0_2px_16px_rgba(23,28,49,0.04)]"
          : "bg-white/75 backdrop-blur-sm border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo href="/" />

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1 rounded-full bg-[#F7F9FF]/80 p-1 border border-[#E8ECF4]/80"
        >
          {SITE_CONFIG.navItems.map((item, idx) => (
            <Link
              key={item.label}
              href={item.href}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-150 ${
                idx === 0
                  ? "bg-white text-[#171C31] shadow-xs font-semibold"
                  : "text-[#68738A] hover:text-[#171C31] hover:bg-white/60"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-3">
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E8ECF4] bg-white text-[#171C31] transition-colors hover:bg-[#F7F9FF] dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            {darkMode ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <Link
            href={SITE_CONFIG.routes.login}
            className="inline-flex h-10 items-center justify-center rounded-full border border-[#E8ECF4] bg-white px-5 text-sm font-semibold text-[#171C31] transition-all duration-150 hover:border-[#D0D8EA] hover:bg-[#F7F9FF] active:scale-[0.98]"
          >
            Login
          </Link>
          <Link
            href={SITE_CONFIG.routes.signup}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#171C31] px-5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#252C49] hover:-translate-y-0.5 active:translate-y-0 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <span>Start Free Trial</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E8ECF4] bg-white text-[#171C31] hover:bg-[#F7F9FF] dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300"
          >
            {darkMode ? (
              <Sun className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Moon className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation-panel"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E8ECF4] bg-white text-[#171C31] hover:bg-[#F7F9FF]"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-navigation-panel"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden border-b border-[#E8ECF4] bg-white/98 backdrop-blur-md px-4 pb-6 pt-3 shadow-lg"
            style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {SITE_CONFIG.navItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center rounded-xl px-3.5 text-[15px] font-medium text-[#171C31] hover:bg-[#F7F9FF] hover:text-[#3978F6]"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 border-t border-[#E8ECF4] pt-4">
              <Link
                href={SITE_CONFIG.routes.login}
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#E8ECF4] bg-white px-5 text-sm font-semibold text-[#171C31] hover:bg-[#F7F9FF]"
              >
                Login
              </Link>
              <Link
                href={SITE_CONFIG.routes.signup}
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#171C31] px-5 text-sm font-semibold text-white hover:bg-[#252C49]"
              >
                <span>Start Free Trial</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
    </>
  );
}
