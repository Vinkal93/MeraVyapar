import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, HelpCircle, MessageSquare } from "lucide-react";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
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

            <form action="/" method="get" className="mt-7 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="support-name"
                    className="block text-xs font-semibold text-[#171C31] mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="support-name"
                    name="name"
                    type="text"
                    required
                    placeholder="Your name"
                    className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3.5 text-sm text-[#171C31] focus:border-[#3978F6] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="support-email"
                    className="block text-xs font-semibold text-[#171C31] mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="support-email"
                    name="email"
                    type="email"
                    required
                    placeholder="you@business.in"
                    className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3.5 text-sm text-[#171C31] focus:border-[#3978F6] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="support-message"
                  className="block text-xs font-semibold text-[#171C31] mb-1.5"
                >
                  Message
                </label>
                <textarea
                  id="support-message"
                  name="message"
                  rows={4}
                  required
                  placeholder="Tell us about your business or question..."
                  className="w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] p-3.5 text-sm text-[#171C31] focus:border-[#3978F6] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#171C31] px-6 text-sm font-semibold text-white hover:bg-[#252C49]"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>Submit Request</span>
              </button>
            </form>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
