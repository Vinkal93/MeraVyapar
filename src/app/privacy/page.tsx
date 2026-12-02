import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { PdfDownloadButton } from "@/components/ui/pdf-download-button";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy Policy & Data Protection practices for ${SITE_CONFIG.name}.`,
};

const SECTIONS = [
  {
    title: "1. Information We Collect",
    body: "We collect business registration information (Business Name, GSTIN, Address, Contact Details), user account credentials (stored as salted scrypt hashes or verified Firebase Auth tokens), and operational records you create in Mera Vyapar including products, customers, suppliers, invoices, purchase bills, GST summaries, and double-entry accounting vouchers.",
  },
  {
    title: "2. Multi-Tenant Data Isolation",
    body: "Each business workspace on Mera Vyapar is strictly isolated by tenant ID on the server. Every database query, report, export, and audit log verifies your authenticated session and active business membership before returning or mutating any data.",
  },
  {
    title: "3. Financial, GST & Audit Data Retention",
    body: "Accounting vouchers, finalized invoices, stock movements, and audit logs are preserved to maintain historical tax and statutory accuracy. Sensitive fields such as passwords, tokens, and full bank account numbers are redacted in audit logs and masked in standard UI views.",
  },
  {
    title: "4. Security Controls",
    body: "All traffic is encrypted in transit via HTTPS/TLS. Sessions use HTTP-only signed cookies, role-based access control (RBAC) is enforced on every API route, and sensitive banking/credential fields are never exposed to unauthorized roles.",
  },
  {
    title: "5. Your Rights (DPDP Act 2023)",
    body: "Business owners can export their complete workspace data in JSON, CSV, or Excel formats at any time from Settings → Backup & Data, update business profile details, revoke active device sessions, or request account deactivation via support@meravyapar.in.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#F7F9FF] text-[#171C31]">
      <div className="print:hidden">
        <Navbar />
      </div>
      <main className="mx-auto max-w-[920px] px-4 py-14 sm:px-6 lg:px-8 print:py-4">
        <div className="rounded-3xl border border-[#E8ECF4] bg-white p-8 sm:p-10 shadow-xs print:border-0 print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAECF0] pb-6">
            <div>
              <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#3978F6]">
                Legal &amp; Compliance
              </span>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
                Privacy Policy
              </h1>
              <p className="mt-1 text-xs text-[#68738A]">
                Effective Date: December 1, 2026 • {SITE_CONFIG.name} SaaS Platform
              </p>
            </div>
            <PdfDownloadButton label="Download Privacy Policy PDF" />
          </div>

          <div className="mt-8 space-y-6">
            {SECTIONS.map((s) => (
              <section key={s.title} className="space-y-2">
                <h2 className="text-base font-bold text-[#171C31]">{s.title}</h2>
                <p className="text-sm leading-relaxed text-[#475467]">{s.body}</p>
              </section>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border border-[#EAECF0] bg-[#F7F9FF] p-4 text-xs text-[#68738A]">
            Questions regarding privacy or data protection may be sent to{" "}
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
