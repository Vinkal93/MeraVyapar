import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { MotionReveal } from "./motion-primitives";

export function CtaSection() {
  return (
    <section aria-label="Get started with Mera Vyapar" className="pb-14 sm:pb-20">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <MotionReveal>
          <div className="relative overflow-hidden rounded-3xl border border-[#DCE7FE] bg-gradient-to-r from-[#EAF1FF] via-[#F2F4FF] to-[#F0EEFF] px-6 py-8 sm:px-10 sm:py-10 shadow-[0_14px_36px_rgba(57,120,246,0.08)]">
            {/* Decorative shapes */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/50 blur-xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-10 -bottom-10 h-36 w-36 rounded-full bg-[#3978F6]/10 blur-xl"
            />

            <div className="relative flex flex-col items-center justify-between gap-6 text-center md:flex-row md:text-left">
              {/* Left Rocket SVG */}
              <div className="flex shrink-0 items-center justify-center">
                <svg
                  width="80"
                  height="80"
                  viewBox="0 0 88 88"
                  fill="none"
                  aria-hidden="true"
                  className="drop-shadow-[0_10px_18px_rgba(57,120,246,0.22)]"
                >
                  {/* Flame */}
                  <path
                    d="M24 64 C18 70, 16 74, 22 72 C26 70, 30 66, 30 62 Z"
                    fill="#FF8A3D"
                  />
                  <path
                    d="M25 63 C21 67, 20 69, 24 68 C26 67, 28 64, 28 62 Z"
                    fill="#FFD166"
                  />
                  {/* Fins */}
                  <path d="M32 48 L22 52 L28 60 Z" fill="#3978F6" />
                  <path d="M40 56 L36 66 L28 60 Z" fill="#3978F6" />
                  {/* Rocket Body */}
                  <path
                    d="M64 24 C56 24, 42 32, 30 48 L40 58 C56 46, 64 32, 64 24 Z"
                    fill="#FFFFFF"
                    stroke="#171C31"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  {/* Nose Cone */}
                  <path
                    d="M64 24 C60 24, 54 27, 49 32 L56 39 C61 34, 64 28, 64 24 Z"
                    fill="#3978F6"
                  />
                  {/* Window */}
                  <circle
                    cx="46"
                    cy="42"
                    r="5.5"
                    fill="#EAF1FF"
                    stroke="#3978F6"
                    strokeWidth="2.5"
                  />
                </svg>
              </div>

              {/* Center Text */}
              <div className="flex-1">
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#171C31]">
                  Ready to Grow Your Business with Mera Vyapar?
                </h2>
                <p className="mt-1.5 text-sm sm:text-base text-[#68738A]">
                  Join businesses choosing simpler and smarter business
                  management.
                </p>
              </div>

              {/* Right CTA */}
              <div className="shrink-0">
                <Link
                  href={SITE_CONFIG.routes.signup}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#171C31] px-7 text-sm sm:text-[15px] font-semibold text-white shadow-[0_10px_24px_rgba(23,28,49,0.16)] transition-all duration-150 hover:bg-[#252C49] hover:-translate-y-0.5"
                >
                  <span>Start Free Trial</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </MotionReveal>
      </div>
    </section>
  );
}
