import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { buildPageMetadata, listPublishedBlogPosts } from "@/lib/seo-engine";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("/blog");
}

export default function BlogIndexPage() {
  const posts = listPublishedBlogPosts();
  const categories = Array.from(
    new Set(posts.map((p) => String(p.category || "Guides")))
  );

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-white dark:bg-[#0b1120] text-[#171C31] dark:text-slate-100 py-14 sm:py-16">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF1FF] dark:bg-blue-950/60 px-3.5 py-1 text-xs font-semibold text-[#3478F6]">
              <BookOpen className="h-3.5 w-3.5" />
              Mera Vyapar Knowledge Hub
            </span>
            <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight">
              Billing, GST & Inventory Guides for Indian Businesses
            </h1>
            <p className="mt-3 text-base text-[#475467] dark:text-slate-300">
              Practical, fact-checked guides on GST invoicing, inventory valuation, thermal printing, and cloud business operations.
            </p>
          </div>

          {categories.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {categories.map((cat) => (
                <span
                  key={cat}
                  className="rounded-full border border-[#EAECF0] dark:border-slate-800 bg-[#F9FAFB] dark:bg-slate-900 px-3 py-1 text-xs font-medium text-[#475467] dark:text-slate-300"
                >
                  {cat}
                </span>
              ))}
            </div>
          )}

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {posts.map((post) => (
              <article
                key={String(post.id)}
                className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between shadow-xs hover:border-[#3478F6] transition"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#3478F6]">
                    {String(post.category)}
                  </span>
                  <h2 className="mt-2 text-lg font-bold leading-snug">
                    <Link
                      href={`/blog/${String(post.slug)}`}
                      className="hover:text-[#3478F6]"
                    >
                      {String(post.title)}
                    </Link>
                  </h2>
                  <p className="mt-2 text-sm text-[#667085] dark:text-slate-400 line-clamp-3">
                    {String(post.excerpt)}
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-[#F2F4F7] dark:border-slate-800 flex items-center justify-between text-xs text-[#667085]">
                  <span>{String(post.published_at || "").slice(0, 10)}</span>
                  <Link
                    href={`/blog/${String(post.slug)}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#3478F6]"
                  >
                    Read Guide
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
