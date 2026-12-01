import {
  BarChart3,
  Boxes,
  CheckCircle2,
  FileText,
  Layers,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { MotionReveal } from "./motion-primitives";

const HIGHLIGHT_ICONS = {
  shield: ShieldCheck,
  layers: Layers,
  smartphone: Smartphone,
} as const;

export function GrowthSection() {
  return (
    <section
      id="about"
      className="py-14 sm:py-20 bg-[#F7F9FF]/60 border-y border-[#EDF1F9]"
    >
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
          {/* Left: Storefront SVG Illustration with Floating Pills */}
          <MotionReveal className="lg:col-span-5">
            <div className="relative mx-auto flex max-w-[380px] items-center justify-center py-6">
              {/* Soft blue circular backdrop */}
              <div
                aria-hidden="true"
                className="absolute h-64 w-64 sm:h-72 sm:w-72 rounded-full bg-gradient-to-br from-[#EAF1FF] to-[#F0EEFF]"
              />

              {/* Floating mini label: Billing */}
              <div className="absolute left-1 top-8 sm:left-2 z-10 flex items-center gap-2 rounded-xl border border-[#E8ECF4] bg-white px-3 py-2 shadow-[0_8px_20px_rgba(23,28,49,0.08)]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EAF1FF] text-[#3978F6]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-[#171C31]">Billing</span>
              </div>

              {/* Floating mini label: Reports */}
              <div className="absolute right-2 top-3 sm:right-4 z-10 flex items-center gap-2 rounded-xl border border-[#E8ECF4] bg-white px-3 py-2 shadow-[0_8px_20px_rgba(23,28,49,0.08)]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F0EEFF] text-[#6D5AE6]">
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-[#171C31]">Reports</span>
              </div>

              {/* Floating mini label: Inventory */}
              <div className="absolute right-0 top-1/2 -translate-y-1/2 z-10 flex items-center gap-2 rounded-xl border border-[#E8ECF4] bg-white px-3 py-2 shadow-[0_8px_20px_rgba(23,28,49,0.08)]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF4E5] text-[#E68A1E]">
                  <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-[#171C31]">Inventory</span>
              </div>

              {/* Floating mini label: Growth */}
              <div className="absolute right-4 bottom-4 z-10 flex items-center gap-2 rounded-xl border border-[#E8ECF4] bg-white px-3 py-2 shadow-[0_8px_20px_rgba(23,28,49,0.08)]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E9F9F1] text-[#20B47A]">
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-[#171C31]">Growth</span>
              </div>

              {/* Custom Retail Shop SVG */}
              <svg
                viewBox="0 0 260 220"
                className="relative z-0 h-56 w-64 sm:h-60 sm:w-72 drop-shadow-[0_16px_28px_rgba(23,28,49,0.12)]"
                role="img"
                aria-label="Retail storefront illustration"
              >
                {/* Ground shadow */}
                <ellipse cx="130" cy="196" rx="95" ry="12" fill="#DCE6FA" />

                {/* Shop Building */}
                <rect
                  x="52"
                  y="78"
                  width="156"
                  height="112"
                  rx="8"
                  fill="#FFFFFF"
                  stroke="#DCE4F2"
                  strokeWidth="2"
                />

                {/* Roof / Awning */}
                <path
                  d="M40 78 L55 46 L205 46 L220 78 Z"
                  fill="#E85A4F"
                />
                {/* Awning stripes */}
                <path d="M68 46 L58 78 L78 78 L86 46 Z" fill="#FFFFFF" opacity="0.92" />
                <path d="M104 46 L98 78 L118 78 L122 46 Z" fill="#FFFFFF" opacity="0.92" />
                <path d="M140 46 L138 78 L158 78 L158 46 Z" fill="#FFFFFF" opacity="0.92" />
                <path d="M176 46 L178 78 L198 78 L192 46 Z" fill="#FFFFFF" opacity="0.92" />

                {/* Awning Scallops */}
                <rect x="40" y="78" width="180" height="8" rx="4" fill="#D6493E" />

                {/* Door */}
                <rect
                  x="110"
                  y="112"
                  width="40"
                  height="78"
                  rx="4"
                  fill="#8B5E3C"
                />
                <rect
                  x="116"
                  y="118"
                  width="28"
                  height="32"
                  rx="2"
                  fill="#EAF1FF"
                />
                <circle cx="144" cy="154" r="2.5" fill="#F6C85F" />

                {/* Left Window */}
                <rect
                  x="64"
                  y="108"
                  width="34"
                  height="40"
                  rx="4"
                  fill="#EAF1FF"
                  stroke="#C7D7F6"
                  strokeWidth="2"
                />
                <line x1="64" y1="128" x2="98" y2="128" stroke="#C7D7F6" strokeWidth="1.5" />

                {/* Right Window */}
                <rect
                  x="162"
                  y="108"
                  width="34"
                  height="40"
                  rx="4"
                  fill="#EAF1FF"
                  stroke="#C7D7F6"
                  strokeWidth="2"
                />
                <line x1="162" y1="128" x2="196" y2="128" stroke="#C7D7F6" strokeWidth="1.5" />

                {/* Left Plant */}
                <rect x="34" y="166" width="18" height="22" rx="3" fill="#D9825B" />
                <circle cx="43" cy="154" r="12" fill="#20B47A" />
                <circle cx="36" cy="160" r="8" fill="#189B67" />

                {/* Right Plant */}
                <rect x="208" y="166" width="18" height="22" rx="3" fill="#D9825B" />
                <circle cx="217" cy="154" r="12" fill="#20B47A" />
                <circle cx="224" cy="160" r="8" fill="#189B67" />
              </svg>
            </div>
          </MotionReveal>

          {/* Center: Benefits Copy */}
          <MotionReveal delay={0.08} className="lg:col-span-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE7FE] bg-white px-3 py-1 text-xs font-semibold text-[#3978F6]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Why Choose Mera Vyapar?
            </span>

            <h2 className="mt-4 text-[clamp(1.7rem,2.8vw,2.2rem)] font-extrabold leading-[1.15] tracking-tight text-[#171C31]">
              Smart Tools for Better Business Growth
            </h2>

            <p className="mt-3.5 text-base leading-relaxed text-[#68738A]">
              Modern features, simple interface aur powerful analytics ke saath,
              Mera Vyapar banaye aapke business ko aur bhi successful.
            </p>

            <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SITE_CONFIG.growthBenefits.map((benefit) => (
                <li
                  key={benefit}
                  className="flex items-center gap-2 text-sm font-semibold text-[#171C31]"
                >
                  <CheckCircle2
                    className="h-4 w-4 text-[#3978F6] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </MotionReveal>

          {/* Right: Narrow Product Highlights Panel (No invented numbers) */}
          <MotionReveal delay={0.14} className="lg:col-span-3">
            <div className="rounded-2xl border border-[#E8ECF4] bg-white p-5 shadow-[0_8px_28px_rgba(23,28,49,0.04)] space-y-4">
              {SITE_CONFIG.growthHighlights.map((item, idx) => {
                const Icon = HIGHLIGHT_ICONS[item.icon];
                return (
                  <div
                    key={item.title}
                    className={`flex items-start gap-3 ${
                      idx !== SITE_CONFIG.growthHighlights.length - 1
                        ? "border-b border-[#EDF1F9] pb-4"
                        : ""
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF1FF] text-[#3978F6]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#171C31]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#68738A]">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </MotionReveal>
        </div>
      </div>
    </section>
  );
}
