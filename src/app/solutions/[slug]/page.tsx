import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight } from "lucide-react";
import { BUSINESS_SOLUTIONS } from "@/config/solutions";
import { SITE_CONFIG } from "@/config/site";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildPageMetadata,
  buildSoftwareApplicationSchema,
} from "@/lib/seo-engine";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export function generateStaticParams() {
  return BUSINESS_SOLUTIONS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return buildPageMetadata(`/solutions/${slug}`);
}

export default async function SolutionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const solution = BUSINESS_SOLUTIONS.find((s) => s.slug === slug);
  if (!solution) notFound();

  const breadcrumbItems = [
    { name: "Home", path: "/" },
    { name: "Solutions", path: "/solutions" },
    { name: solution.shortLabel, path: `/solutions/${solution.slug}` },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      buildSoftwareApplicationSchema(),
      buildBreadcrumbSchema(breadcrumbItems),
      ...(solution.faqs && solution.faqs.length > 0 ? [buildFaqSchema(solution.faqs)] : []),
    ],
  };

  return (
    <div className="min-h-screen bg-[#F7F9FF] text-[#171C31]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />
      <main className="mx-auto max-w-[1040px] px-4 py-14 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#68738A] mb-3">
          <Link href="/" className="hover:text-[#171C31]">Home</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href="/solutions" className="hover:text-[#171C31]">Solutions</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-semibold text-[#171C31]">{solution.shortLabel}</span>
        </nav>

        <Link
          href="/solutions"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#68738A] hover:text-[#171C31]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Solutions
        </Link>

        <div className="mt-6 rounded-3xl border border-[#E8ECF4] bg-white p-8 sm:p-10 shadow-xs">
          <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#3978F6]">
            {solution.shortLabel}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {solution.title}
          </h1>
          <p className="mt-3 text-base text-[#68738A]">{solution.description}</p>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {solution.highlights.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 rounded-2xl border border-[#EAECF0] bg-[#F7F9FF] p-4 text-sm text-[#172033]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <h2 className="mt-10 text-xl font-bold text-[#171C31]">
            Key Industry Workflows
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {solution.workflows.map((wf, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#EAECF0] bg-white p-5"
              >
                <h3 className="text-sm font-bold text-[#171C31]">{wf.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#68738A]">
                  {wf.detail}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-[#EAECF0] pt-6">
            <Link
              href={SITE_CONFIG.routes.signup}
              className="inline-flex items-center gap-2 rounded-xl bg-[#171C31] px-5 py-3 text-sm font-semibold text-white hover:bg-[#252C49]"
            >
              Start Free Trial
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={SITE_CONFIG.routes.login}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE3F0] bg-white px-5 py-3 text-sm font-semibold text-[#171C31] hover:bg-[#F7F9FF]"
            >
              Try Demo Store
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
