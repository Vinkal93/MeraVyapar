"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CheckCircle2, Play, Sparkles } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { DashboardPreview } from "./dashboard-preview";

export function HeroSection() {
  const prefersReducedMotion = useReducedMotion();

  const fadeUp = (delay: number) =>
    prefersReducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <section
      id="home"
      className="relative overflow-hidden bg-gradient-to-b from-[#F7F9FF] via-[#FAFBFD] to-white pt-8 pb-14 sm:pt-12 sm:pb-20 lg:pt-14 lg:pb-24"
    >
      {/* Decorative background shapes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-24 h-[440px] w-[440px] rounded-full bg-[#EAF1FF]/80 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-24 right-1/4 h-[320px] w-[320px] rounded-full bg-[#F0EEFF]/80 blur-3xl"
      />

      <div className="relative mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
          {/* Left Column */}
          <div className="lg:col-span-6">
            <motion.div {...fadeUp(0)}>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE7FE] bg-[#EAF1FF]/80 px-3.5 py-1.5 text-xs font-semibold text-[#3978F6]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {SITE_CONFIG.badge}
              </span>
            </motion.div>

            <motion.h1
              {...fadeUp(0.06)}
              className="mt-5 text-[clamp(2.25rem,4.6vw,3.5rem)] font-extrabold leading-[1.08] tracking-tight text-[#171C31]"
            >
              {SITE_CONFIG.name}
            </motion.h1>

            <motion.p
              {...fadeUp(0.12)}
              className="mt-2 text-[clamp(1.5rem,3vw,2.25rem)] font-bold leading-[1.2] tracking-tight text-[#171C31]"
            >
              Sab Kuch,{" "}
              <span className="text-[#3978F6]">Ek Software</span> Mein
            </motion.p>

            <motion.p
              {...fadeUp(0.18)}
              className="mt-4 max-w-[520px] text-base sm:text-[17px] leading-relaxed text-[#68738A]"
            >
              Billing, Sales, Purchase, Inventory, Reports aur bahut kuch... Ab
              apne business ko digital banaye, aasani ke saath.
            </motion.p>

            <motion.div
              {...fadeUp(0.24)}
              className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <Link
                href={SITE_CONFIG.routes.signup}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#171C31] px-7 text-[15px] font-semibold text-white shadow-[0_10px_24px_rgba(23,28,49,0.16)] transition-all duration-150 hover:bg-[#252C49] hover:-translate-y-0.5 active:translate-y-0"
              >
                <span>Start Free Trial</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="#product-preview"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#DCE3F0] bg-white px-6 text-[15px] font-semibold text-[#171C31] shadow-xs transition-all duration-150 hover:border-[#C5D1E8] hover:bg-[#F7F9FF]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#171C31] text-white">
                  <Play className="h-3 w-3 fill-current ml-0.5" aria-hidden="true" />
                </span>
                <span>Explore Preview</span>
              </Link>
            </motion.div>

            <motion.ul
              {...fadeUp(0.3)}
              className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm font-medium text-[#171C31]"
            >
              {SITE_CONFIG.heroTrustBadges.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2
                    className="h-4 w-4 text-[#3978F6] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </motion.ul>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-6">
            <DashboardPreview />
          </div>
        </div>
      </div>
    </section>
  );
}
