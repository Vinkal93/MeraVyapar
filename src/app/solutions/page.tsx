import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { BUSINESS_SOLUTIONS } from "@/config/solutions";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: "Business Solutions",
  description:
    "Industry-specific billing, inventory, GST, and accounting solutions for Indian retail, wholesale, pharmacy, supermarkets, and service businesses.",
};

export default function SolutionsIndexPage() {
  return (
    <div className="min-h-screen bg-[#F7F9FF] text-[#171C31]">
      <Navbar />
      <main className="mx-auto max-w-[1240px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-[#3978F6]">
            Industry Solutions
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Built for every Indian Vyapar
          </h1>
          <p className="mt-3 text-base text-[#68738A]">
            Explore how Mera Vyapar adapts billing, inventory, GST compliance,
            and double-entry accounting to your industry workflow.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {BUSINESS_SOLUTIONS.map((sol) => (
            <Link
              key={sol.slug}
              href={`/solutions/${sol.slug}`}
              className="group flex flex-col justify-between rounded-3xl border border-[#E8ECF4] bg-white p-6 shadow-xs transition-all hover:border-[#3978F6]/40 hover:shadow-md"
            >
              <div>
                <h2 className="text-lg font-bold text-[#171C31] group-hover:text-[#3978F6]">
                  {sol.title}
                </h2>
                <p className="mt-2 text-sm text-[#68738A]">{sol.tagline}</p>
                <ul className="mt-4 space-y-2">
                  {sol.highlights.slice(0, 3).map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#475467]">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#3978F6]">
                View Solution Details
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
