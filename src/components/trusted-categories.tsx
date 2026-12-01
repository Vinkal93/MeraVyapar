import {
  Briefcase,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  Warehouse,
} from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { MotionReveal } from "./motion-primitives";

const CATEGORY_ICONS = {
  store: Store,
  warehouse: Warehouse,
  truck: Truck,
  shoppingCart: ShoppingCart,
  briefcase: Briefcase,
  sparkles: Sparkles,
} as const;

export function TrustedCategories() {
  return (
    <section
      aria-label="Business categories supported by Mera Vyapar"
      className="py-6 sm:py-8"
    >
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <MotionReveal>
          <div className="rounded-2xl border border-[#E8ECF4] bg-[#F7F9FF] px-5 py-5 sm:px-8 sm:py-6 shadow-[0_6px_24px_rgba(23,28,49,0.03)]">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="lg:pr-6 lg:border-r lg:border-[#E2E8F5] shrink-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#3978F6]">
                  Trusted by Businesses
                </p>
                <p className="mt-0.5 text-base sm:text-lg font-bold text-[#171C31]">
                  Solutions for Every Business
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:flex lg:flex-1 lg:items-center lg:justify-between lg:gap-4">
                {SITE_CONFIG.businessCategories.map((category) => {
                  const Icon = CATEGORY_ICONS[category.icon];
                  return (
                    <div
                      key={category.label}
                      className="flex items-center gap-2.5 rounded-xl bg-white/75 px-3 py-2.5 border border-[#E8ECF4]/80 lg:border-transparent lg:bg-transparent lg:px-2 lg:py-1"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-[#E8ECF4] text-[#3978F6] shadow-2xs">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="text-xs sm:text-[13px] font-semibold text-[#171C31]">
                        {category.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </MotionReveal>
      </div>
    </section>
  );
}
