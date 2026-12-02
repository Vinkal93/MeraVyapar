import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronRight, HelpCircle } from "lucide-react";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { SEO_LANDING_PAGES, type SeoLandingSpec } from "@/config/seo-pages";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildSoftwareApplicationSchema,
} from "@/lib/seo-engine";

export function SeoLandingTemplate({ spec }: { spec: SeoLandingSpec }) {
  const breadcrumbItems = [
    { name: "Home", path: "/" },
    { name: spec.navLabel, path: spec.slug },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      buildSoftwareApplicationSchema(),
      buildBreadcrumbSchema(breadcrumbItems),
      ...(spec.faqs.length > 0 ? [buildFaqSchema(spec.faqs)] : []),
    ],
  };

  const relatedSpecs = spec.relatedSlugs
    .map((s) => SEO_LANDING_PAGES[s])
    .filter(Boolean);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />
      <main className="flex-1 bg-white dark:bg-[#0b1120] text-[#171C31] dark:text-slate-100">
        <section className="bg-gradient-to-b from-[#F4F8FF] to-white dark:from-slate-900 dark:to-[#0b1120] py-12 sm:py-16 border-b border-[#EAECF0] dark:border-slate-800">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#667085] dark:text-slate-400 mb-5">
              <Link href="/" className="hover:text-[#3478F6]">
                Home
              </Link>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-medium text-[#101828] dark:text-slate-200">
                {spec.navLabel}
              </span>
            </nav>

            <span className="inline-flex rounded-full bg-[#EAF1FF] dark:bg-blue-950/60 px-3.5 py-1 text-xs font-semibold text-[#3478F6]">
              {spec.badge}
            </span>
            <h1 className="mt-4 text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight max-w-4xl">
              {spec.h1}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[#475467] dark:text-slate-300 max-w-3xl leading-relaxed">
              {spec.subtitle}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={spec.ctaHref}
                className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#2563EB] transition"
              >
                {spec.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-semibold hover:bg-[#F9FAFB] dark:hover:bg-slate-800 transition"
              >
                View Pricing (₹499 / ₹999)
              </Link>
            </div>
          </div>
        </section>

        <section className="py-12 sm:py-16">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 space-y-14">
            <div>
              <h2 className="text-2xl font-bold mb-5">Key Capabilities</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {spec.highlights.map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-3 rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-[#F9FAFB] dark:bg-slate-900/60 p-4"
                  >
                    <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0 mt-0.5" />
                    <span className="text-sm font-medium">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-bold mb-5">How It Works in Mera Vyapar</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {spec.workflows.map((wf) => (
                  <div
                    key={wf.step}
                    className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs"
                  >
                    <span className="text-xs font-bold text-[#3478F6]">STEP {wf.step}</span>
                    <h3 className="mt-2 text-base font-bold">{wf.title}</h3>
                    <p className="mt-2 text-sm text-[#667085] dark:text-slate-400 leading-relaxed">
                      {wf.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-bold mb-4">Ideal Use Cases</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {spec.useCases.map((u) => (
                  <li
                    key={u}
                    className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 p-4 text-sm text-[#475467] dark:text-slate-300"
                  >
                    {u}
                  </li>
                ))}
              </ul>
            </div>

            {spec.faqs.length > 0 && (
              <div>
                <h2 className="text-2xl font-bold mb-5">Frequently Asked Questions</h2>
                <div className="space-y-3">
                  {spec.faqs.map((faq) => (
                    <div
                      key={faq.q}
                      className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                    >
                      <h3 className="text-sm font-bold flex items-center gap-2">
                        <HelpCircle className="h-4 w-4 text-[#3478F6] shrink-0" />
                        {faq.q}
                      </h3>
                      <p className="mt-2 text-sm text-[#667085] dark:text-slate-400 leading-relaxed">
                        {faq.a}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {relatedSpecs.length > 0 && (
              <div className="border-t border-[#EAECF0] dark:border-slate-800 pt-10">
                <h2 className="text-lg font-bold mb-4">Related Mera Vyapar Solutions</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {relatedSpecs.map((rel) => (
                    <Link
                      key={rel.slug}
                      href={rel.slug}
                      className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 p-4 hover:border-[#3478F6] transition block"
                    >
                      <p className="text-sm font-bold text-[#3478F6]">{rel.navLabel}</p>
                      <p className="text-xs text-[#667085] dark:text-slate-400 mt-1 line-clamp-2">
                        {rel.description}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
