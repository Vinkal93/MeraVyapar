import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: `Terms and Conditions for ${SITE_CONFIG.name}.`,
};

export default function TermsPage() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-white py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6">
          <h1 className="text-3xl font-extrabold text-[#171C31]">
            Terms &amp; Conditions
          </h1>
          <p className="text-sm leading-relaxed text-[#68738A]">
            By using {SITE_CONFIG.name}, you agree to use the software for
            lawful business accounting, billing, and inventory management
            operations.
          </p>
          <p className="text-sm leading-relaxed text-[#68738A]">
            Plan entitlements, billing cycles, and custom enterprise agreements
            are governed by the selected plan terms at account activation.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
