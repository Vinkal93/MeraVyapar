import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Building2, CheckCircle2, Mail, User } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { CopyrightYear } from "@/components/copyright-year";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "Start Free Trial",
  description: "Create your Mera Vyapar account and set up your business workspace.",
};

export default function SignupPage() {
  return (
    <div className="min-h-screen bg-[#F7F9FF] flex flex-col justify-between px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-[1240px] flex items-center justify-between">
        <BrandLogo href="/" />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#68738A] hover:text-[#171C31]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Home
        </Link>
      </div>

      <main className="mx-auto my-10 w-full max-w-lg rounded-3xl border border-[#E8ECF4] bg-white p-7 sm:p-9 shadow-[0_18px_45px_rgba(23,28,49,0.06)]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF1FF] px-3 py-1 text-xs font-semibold text-[#3978F6]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Onboarding
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-[#171C31]">
          Create your Mera Vyapar account
        </h1>
        <p className="mt-1.5 text-sm text-[#68738A]">
          Start managing billing, inventory, and reports in one place.
        </p>

        <form action="/support" method="get" className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="signup-name"
              className="block text-xs font-semibold text-[#171C31] mb-1.5"
            >
              Your Full Name
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
                aria-hidden="true"
              />
              <input
                id="signup-name"
                name="name"
                type="text"
                required
                placeholder="Rajesh Sharma"
                className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-business"
              className="block text-xs font-semibold text-[#171C31] mb-1.5"
            >
              Business Name
            </label>
            <div className="relative">
              <Building2
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
                aria-hidden="true"
              />
              <input
                id="signup-business"
                name="business"
                type="text"
                required
                placeholder="Sharma General Store"
                className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold text-[#171C31] mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
                aria-hidden="true"
              />
              <input
                id="signup-email"
                name="email"
                type="email"
                required
                placeholder="owner@business.in"
                className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#171C31] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#252C49]"
          >
            Start Free Trial
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#68738A]">
          Already have an account?{" "}
          <Link
            href={SITE_CONFIG.routes.login}
            className="font-semibold text-[#3978F6] hover:underline"
          >
            Login
          </Link>
        </p>
      </main>

      <p className="text-center text-xs text-[#68738A]">
        &copy; <CopyrightYear /> {SITE_CONFIG.name}
      </p>
    </div>
  );
}
