import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Cloud,
  Package,
  ShoppingCart,
  TrendingUp,
  Users,
} from "lucide-react";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Explore Mera Vyapar features: GST billing, purchase management, inventory control, reports, customer ledgers, and cloud access.",
};

const FEATURE_ICONS = {
  cart: ShoppingCart,
  package: Package,
  boxes: Boxes,
  chart: TrendingUp,
  users: Users,
  cloud: Cloud,
} as const;

export default function FeaturesPage() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-white py-14 sm:py-20">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex rounded-full bg-[#EAF1FF] px-3.5 py-1 text-xs font-semibold text-[#3978F6]">
              Complete Feature Suite
            </span>
            <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171C31]">
              Everything you need to run your vyapar smoothly
            </h1>
            <p className="mt-3 text-base text-[#68738A]">
              Designed for Indian retail shops, wholesalers, distributors, and
              supermarkets.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {SITE_CONFIG.features.map((feature) => {
              const Icon = FEATURE_ICONS[feature.icon];
              return (
                <section
                  key={feature.id}
                  id={feature.id}
                  className="rounded-2xl border border-[#E8ECF4] bg-[#FAFBFD] p-6"
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-xl ${feature.accentBg} ${feature.accentColor}`}
                  >
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h2 className="mt-4 text-lg font-bold text-[#171C31]">
                    {feature.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#68738A]">
                    {feature.description}
                  </p>
                </section>
              );
            })}
          </div>

          <div className="mt-12 rounded-2xl border border-[#DCE7FE] bg-[#F7F9FF] p-7 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#171C31]">
                Ready to try these tools for your business?
              </h2>
              <p className="text-sm text-[#68738A]">
                Start free and explore the workspace at your own pace.
              </p>
            </div>
            <Link
              href={SITE_CONFIG.routes.signup}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#171C31] px-6 text-sm font-semibold text-white hover:bg-[#252C49]"
            >
              <span>Start Free Trial</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
