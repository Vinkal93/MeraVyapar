import Link from "next/link";
import { ArrowRight, BookOpen, Building2, FileSpreadsheet, HelpCircle } from "lucide-react";

export const HOME_FAQS = [
  {
    q: "What is Mera Vyapar and who can use it?",
    a: "Mera Vyapar is a cloud-based billing, GST invoicing, inventory, purchase, accounting, and business reporting software built for Indian retail shops, kirana stores, wholesalers, distributors, pharmacies, electronics, hardware, and garment businesses.",
  },
  {
    q: "Does Mera Vyapar support both GST and non-GST billing?",
    a: "Yes. You can enable or disable GST in Business Settings, generate CGST/SGST and IGST invoices with HSN/SAC codes, handle tax-inclusive or tax-exclusive rates, and export GSTR-1 and GSTR-3B summaries.",
  },
  {
    q: "How does inventory and profit calculation work?",
    a: "Mera Vyapar updates stock automatically on every confirmed purchase, sale, return, and stock adjustment using weighted average purchase costing, so you can see real-time stock investment, COGS, Gross Profit, and Net Profit.",
  },
  {
    q: "Can I track customer udhar (receivables) and supplier payables?",
    a: "Yes. Every credit sale and purchase bill updates customer and supplier ledgers automatically. You can record partial payments, view overdue bills, and manage payment follow-ups in one place.",
  },
  {
    q: "Can I try Mera Vyapar before purchasing a plan?",
    a: "Yes. You can start with a 7-day free trial with full workspace access, and then choose a plan starting from ₹499/month (Starter) or ₹999/month (Pro).",
  },
];

const CORE_MODULE_LINKS = [
  { label: "Billing Software India", href: "/billing-software", desc: "Fast invoicing, thermal & A4 PDF bills, split payments" },
  { label: "GST Billing Software", href: "/gst-billing-software", desc: "CGST, SGST, IGST, HSN codes & GSTR exports" },
  { label: "Inventory Management Software", href: "/inventory-management-software", desc: "Weighted average stock value & low-stock alerts" },
  { label: "Retail POS Software", href: "/retail-pos-software", desc: "Quick counter checkout with barcode & cash drawer" },
  { label: "Purchase Management Software", href: "/purchase-management-software", desc: "Supplier bills, POs, payables & purchase returns" },
  { label: "Business Reports Software", href: "/business-reports", desc: "P&L, Balance Sheet, Day Book & Excel/PDF reports" },
];

const SOLUTION_LINKS = [
  { label: "Retail Shops", href: "/solutions/retail" },
  { label: "Kirana Store", href: "/solutions/kirana-store" },
  { label: "Wholesale", href: "/solutions/wholesale" },
  { label: "Distribution", href: "/solutions/distribution" },
  { label: "Pharmacy", href: "/solutions/pharmacy" },
  { label: "Grocery & Supermarket", href: "/solutions/grocery" },
  { label: "Electronics", href: "/solutions/electronics" },
  { label: "Hardware", href: "/solutions/hardware" },
  { label: "Garments", href: "/solutions/garments" },
];

export function HomeSeoSections() {
  return (
    <section
      aria-label="Business solutions, modules and frequently asked questions"
      className="bg-[#FAFBFD] border-t border-[#E8ECF4] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Core Software Modules */}
        <div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3978F6]">
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                Complete Business Suite
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171C31]">
                Explore Billing, GST, Inventory &amp; Reporting Modules
              </h2>
            </div>
            <Link
              href="/features"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3978F6] hover:underline"
            >
              View all features
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_MODULE_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-2xl border border-[#E8ECF4] bg-white p-5 transition-all hover:border-[#3978F6]/50 hover:shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#171C31] group-hover:text-[#3978F6]">
                    {item.label}
                  </h3>
                  <ArrowRight className="h-4 w-4 text-[#8A94A6] group-hover:text-[#3978F6]" aria-hidden="true" />
                </div>
                <p className="mt-1.5 text-sm text-[#68738A]">{item.desc}</p>
              </Link>
            ))}
          </div>
        </div>

        {/* Industry Solutions & Guides */}
        <div className="rounded-3xl border border-[#E8ECF4] bg-white p-6 sm:p-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3978F6]">
                <Building2 className="h-4 w-4" aria-hidden="true" />
                Built for Indian Businesses
              </span>
              <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-[#171C31]">
                Industry-Specific Billing &amp; Stock Workflows
              </h2>
            </div>
            <Link
              href="/blog"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3978F6] hover:underline"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Read Business &amp; GST Guides
            </Link>
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            {SOLUTION_LINKS.map((sol) => (
              <Link
                key={sol.href}
                href={sol.href}
                className="rounded-full border border-[#DCE3F0] bg-[#F7F9FF] px-4 py-2 text-xs sm:text-sm font-semibold text-[#171C31] transition-colors hover:border-[#3978F6] hover:bg-[#EAF1FF] hover:text-[#3978F6]"
              >
                {sol.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Homepage FAQs */}
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3978F6]">
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            Frequently Asked Questions
          </span>
          <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171C31]">
            Common Questions About Mera Vyapar
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {HOME_FAQS.map((faq) => (
              <div
                key={faq.q}
                className="rounded-2xl border border-[#E8ECF4] bg-white p-5"
              >
                <h3 className="text-base font-bold text-[#171C31]">{faq.q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#68738A]">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
