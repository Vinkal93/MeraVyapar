import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { PdfDownloadButton } from "@/components/ui/pdf-download-button";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `Terms of Service for ${SITE_CONFIG.name} business billing, GST, and accounting SaaS.`,
};

const TERMS = [
  {
    title: "1. Acceptance & SaaS License",
    body: "By creating a workspace on Mera Vyapar, you agree to these Terms of Service and receive a non-exclusive, non-transferable license to use our billing, inventory, GST preparation, and double-entry accounting modules for your legitimate business operations.",
  },
  {
    title: "2. Customer Data Ownership",
    body: "You retain 100% ownership of all invoices, ledgers, product catalogs, customer/supplier records, and financial reports created in your workspace. You may export your data at any time.",
  },
  {
    title: "3. GST, Tax & Statutory Compliance Disclaimer",
    body: "Mera Vyapar provides tax calculation, HSN/SAC tracking, GSTR-1/GSTR-3B preparation, and reconciliation tools to assist your accounting workflow. Unless an authorized government GSP/IRP integration is explicitly active and confirmed, generated JSON files and reports are preparation drafts and do not constitute official government filings or professional tax advice.",
  },
  {
    title: "4. Account Security & Role Permissions",
    body: "Workspace owners are responsible for managing staff roles and safeguarding login credentials. All posted financial vouchers and inventory adjustments are recorded in an immutable audit trail.",
  },
  {
    title: "5. Subscriptions, Usage Limits & Governing Law",
    body: "Plan entitlements (Free and Pro) govern workspace limits. These Terms are governed by the laws of India, and any disputes shall be subject to the exclusive jurisdiction of competent courts in India.",
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#F7F9FF] text-[#171C31]">
      <div className="print:hidden">
        <Navbar />
      </div>
      <main className="mx-auto max-w-[920px] px-4 py-14 sm:px-6 lg:px-8 print:py-4">
        <div className="rounded-3xl border border-[#E8ECF4] bg-white p-8 sm:p-10 shadow-xs print:border-0 print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAECF0] pb-6">
            <div>
              <span className="inline-block rounded-full bg-[#F5F0FF] px-3 py-1 text-xs font-bold text-[#8B5CF6]">
                Legal Agreement
              </span>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
                Terms of Service
              </h1>
              <p className="mt-1 text-xs text-[#68738A]">
                Effective Date: December 1, 2026 • {SITE_CONFIG.name}
              </p>
            </div>
            <PdfDownloadButton label="Download Terms PDF" />
          </div>

          <div className="mt-8 space-y-6">
            {TERMS.map((t) => (
              <section key={t.title} className="space-y-2">
                <h2 className="text-base font-bold text-[#171C31]">{t.title}</h2>
                <p className="text-sm leading-relaxed text-[#475467]">{t.body}</p>
              </section>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border border-[#EAECF0] bg-[#F7F9FF] p-4 text-xs text-[#68738A]">
            For legal or billing inquiries, contact{" "}
            <strong className="text-[#171C31]">support@meravyapar.in</strong>.
          </div>
        </div>
      </main>
      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  );
}
