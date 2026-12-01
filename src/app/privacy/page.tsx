import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy Policy for ${SITE_CONFIG.name}.`,
};

export default function PrivacyPage() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-white py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6">
          <h1 className="text-3xl font-extrabold text-[#171C31]">
            Privacy Policy
          </h1>
          <p className="text-sm leading-relaxed text-[#68738A]">
            {SITE_CONFIG.name} respects the privacy of business owners and their
            records. Information entered into your workspace is used strictly to
            deliver billing, inventory, and reporting functionality.
          </p>
          <p className="text-sm leading-relaxed text-[#68738A]">
            For questions regarding data handling or account removal, please
            reach out through our Support page.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
