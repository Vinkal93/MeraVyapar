import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { BUSINESS_SOLUTIONS } from "@/config/solutions";
import { BrandLogo } from "./brand-logo";
import { CopyrightYear } from "./copyright-year";

export function Footer() {
  return (
    <footer className="border-t border-[#E8ECF4] bg-[#F7F9FF]/75">
      <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Brand Summary */}
          <div className="md:col-span-4">
            <BrandLogo href="/" compact />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#68738A]">
              All-in-one billing, inventory, purchase, accounting, GST, and
              reporting software built for Indian retail shops, wholesalers,
              distributors, and supermarkets.
            </p>
          </div>

          {/* Product Links */}
          <div className="md:col-span-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#171C31]">
              Product
            </p>
            <ul className="mt-3 space-y-2 text-sm text-[#68738A]">
              <li>
                <Link
                  href={SITE_CONFIG.routes.features}
                  className="hover:text-[#3978F6] transition-colors"
                >
                  Features
                </Link>
              </li>
              <li>
                <Link
                  href="/#pricing"
                  className="hover:text-[#3978F6] transition-colors"
                >
                  Pricing
                </Link>
              </li>
              <li>
                <Link
                  href="/#about"
                  className="hover:text-[#3978F6] transition-colors"
                >
                  About
                </Link>
              </li>
              <li>
                <Link
                  href={SITE_CONFIG.routes.support}
                  className="hover:text-[#3978F6] transition-colors"
                >
                  Support &amp; Contact
                </Link>
              </li>
            </ul>
          </div>

          {/* Solutions Links */}
          <div className="md:col-span-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#171C31]">
              Solutions
            </p>
            <ul className="mt-3 space-y-2 text-sm text-[#68738A]">
              {BUSINESS_SOLUTIONS.map((sol) => (
                <li key={sol.slug}>
                  <Link
                    href={`/solutions/${sol.slug}`}
                    className="hover:text-[#3978F6] transition-colors"
                  >
                    {sol.shortLabel}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/solutions"
                  className="font-semibold text-[#3978F6] hover:underline"
                >
                  All Solutions →
                </Link>
              </li>
            </ul>
          </div>

          {/* Account & Legal */}
          <div className="md:col-span-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#171C31]">
              Account &amp; Legal
            </p>
            <ul className="mt-3 space-y-2 text-sm text-[#68738A]">
              <li>
                <Link
                  href={SITE_CONFIG.routes.login}
                  className="hover:text-[#3978F6] transition-colors"
                >
                  Login
                </Link>
              </li>
              <li>
                <Link
                  href={SITE_CONFIG.routes.signup}
                  className="hover:text-[#3978F6] transition-colors"
                >
                  Start Free Trial
                </Link>
              </li>
              <li>
                <Link
                  href={SITE_CONFIG.routes.privacy}
                  className="hover:text-[#3978F6] transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href={SITE_CONFIG.routes.terms}
                  className="hover:text-[#3978F6] transition-colors"
                >
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-[#E8ECF4] pt-6 text-xs text-[#68738A] sm:flex-row">
          <p>
            &copy; <CopyrightYear /> {SITE_CONFIG.name}. All rights reserved.
          </p>
          <p>Designed for Indian SMBs</p>
        </div>
      </div>
    </footer>
  );
}
