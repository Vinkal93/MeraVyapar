import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Cloud,
  Package,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { MotionReveal } from "./motion-primitives";

const FEATURE_ICONS = {
  cart: ShoppingCart,
  package: Package,
  boxes: Boxes,
  chart: TrendingUp,
  users: Users,
  cloud: Cloud,
} as const;

export function FeaturesSection() {
  return (
    <section id="features" className="py-14 sm:py-20 bg-white">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left Header */}
          <MotionReveal className="lg:col-span-4 lg:sticky lg:top-28">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE7FE] bg-[#EAF1FF]/70 px-3 py-1 text-xs font-semibold text-[#3978F6]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Powerful Features
            </span>

            <h2 className="mt-4 text-[clamp(1.75rem,3vw,2.35rem)] font-extrabold leading-[1.15] tracking-tight text-[#171C31]">
              Complete Business Management Solution
            </h2>

            <p className="mt-3.5 text-base leading-relaxed text-[#68738A]">
              Mera Vyapar ke saath apne business ke har pehlu ko manage karein —
              ek hi platform par.
            </p>

            <div className="mt-6">
              <Link
                href={SITE_CONFIG.routes.features}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#171C31] px-6 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#252C49] hover:-translate-y-0.5"
              >
                <span>Explore All Features</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </MotionReveal>

          {/* Right 3x2 Feature Cards Grid */}
          <div className="lg:col-span-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SITE_CONFIG.features.map((feature, index) => {
                const Icon = FEATURE_ICONS[feature.icon];
                return (
                  <MotionReveal key={feature.id} delay={index * 0.05}>
                    <Link
                      href={`${SITE_CONFIG.routes.features}#${feature.id}`}
                      className="group flex h-full flex-col rounded-2xl border border-[#E8ECF4] bg-white p-5 sm:p-6 shadow-[0_4px_20px_rgba(23,28,49,0.03)] transition-all duration-200 hover:-translate-y-1 hover:border-[#C9D8FB] hover:shadow-[0_14px_32px_rgba(57,120,246,0.09)]"
                    >
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${feature.accentBg} ${feature.accentColor} transition-transform duration-200 group-hover:scale-105`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>

                      <h3 className="mt-4 text-base font-bold text-[#171C31] group-hover:text-[#3978F6] transition-colors">
                        {feature.title}
                      </h3>

                      <p className="mt-1.5 text-sm leading-relaxed text-[#68738A]">
                        {feature.description}
                      </p>
                    </Link>
                  </MotionReveal>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
