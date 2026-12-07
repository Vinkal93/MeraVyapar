import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, HelpCircle } from "lucide-react";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { SupportFormClient } from "@/components/support/support-form-client";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "Support & Contact",
  description: "Get help with Mera Vyapar onboarding, billing, or enterprise inquiries.",
};

export default function SupportPage() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-[#F7F9FF] py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#68738A] hover:text-[#171C31]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Link>

          <div className="mt-6 rounded-3xl border border-[#E8ECF4] bg-white p-7 sm:p-10 shadow-[0_14px_36px_rgba(23,28,49,0.05)]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF1FF] px-3 py-1 text-xs font-semibold text-[#3978F6]">
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Support &amp; Enterprise Inquiries
            </span>

            <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold text-[#171C31]">
              How can we help your business?
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#68738A]">
              Reach out for onboarding guidance, plan questions, or custom
              enterprise requirements for {SITE_CONFIG.name}.
            </p>

            <SupportFormClient />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
