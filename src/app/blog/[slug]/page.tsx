import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import {
  buildBreadcrumbSchema,
  getBlogPostBySlug,
  getSiteUrl,
  listPublishedBlogPosts,
} from "@/lib/seo-engine";

export function generateStaticParams() {
  return listPublishedBlogPosts().map((p) => ({ slug: String(p.slug) }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) {
    return { title: "Article Not Found", robots: { index: false, follow: false } };
  }
  const siteUrl = getSiteUrl();
  const title = String(post.seo_title || post.title);
  const description = String(post.seo_description || post.excerpt);
  const canonical = `${siteUrl}/blog/${slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      url: canonical,
      title,
      description,
      publishedTime: String(post.published_at || ""),
      modifiedTime: String(post.updated_at || ""),
    },
  };
}

async function BlogPostContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) notFound();

  const siteUrl = getSiteUrl();
  const related = listPublishedBlogPosts()
    .filter((p) => String(p.slug) !== slug)
    .slice(0, 2);

  const paragraphs = String(post.content_md || "")
    .split(/\n\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: String(post.title),
        description: String(post.excerpt),
        author: {
          "@type": "Organization",
          name: String(post.author_name || "Mera Vyapar Editorial Team"),
        },
        publisher: {
          "@type": "Organization",
          name: "Mera Vyapar",
          url: siteUrl,
        },
        datePublished: String(post.published_at || ""),
        dateModified: String(post.updated_at || ""),
        mainEntityOfPage: `${siteUrl}/blog/${slug}`,
      },
      buildBreadcrumbSchema([
        { name: "Home", path: "/" },
        { name: "Blog", path: "/blog" },
        { name: String(post.title), path: `/blog/${slug}` },
      ]),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />
      <main className="flex-1 bg-white dark:bg-[#0b1120] text-[#171C31] dark:text-slate-100 py-12 sm:py-16">
        <article className="mx-auto max-w-3xl px-4 sm:px-6">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#667085] mb-6">
            <Link href="/" className="hover:text-[#3478F6]">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link href="/blog" className="hover:text-[#3478F6]">
              Blog
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="truncate">{String(post.title)}</span>
          </nav>

          <span className="inline-block rounded-full bg-[#EAF1FF] dark:bg-blue-950/60 px-3 py-1 text-xs font-semibold text-[#3478F6]">
            {String(post.category)}
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {String(post.title)}
          </h1>
          <p className="mt-3 text-xs text-[#667085]">
            By {String(post.author_name || "Mera Vyapar Editorial Team")} • Updated{" "}
            {String(post.updated_at || "").slice(0, 10)}
          </p>

          <div className="mt-8 space-y-5 text-base leading-relaxed text-[#344054] dark:text-slate-300">
            {paragraphs.map((block, idx) => {
              if (block.startsWith("## ")) {
                return (
                  <h2 key={idx} className="text-xl font-bold text-[#101828] dark:text-slate-100 pt-3">
                    {block.replace(/^##\s+/, "")}
                  </h2>
                );
              }
              if (block.startsWith("### ")) {
                return (
                  <h3 key={idx} className="text-lg font-bold text-[#101828] dark:text-slate-100 pt-2">
                    {block.replace(/^###\s+/, "")}
                  </h3>
                );
              }
              if (block.split("\n").every((line) => line.trim().startsWith("- "))) {
                return (
                  <ul key={idx} className="list-disc pl-6 space-y-1.5">
                    {block.split("\n").map((line, i) => (
                      <li key={i}>{line.trim().replace(/^-\s+/, "")}</li>
                    ))}
                  </ul>
                );
              }
              return <p key={idx}>{block}</p>;
            })}
          </div>

          <div className="mt-8 rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-[#F9FAFB] dark:bg-slate-900/50 p-5">
            <h2 className="text-sm font-bold text-[#101828] dark:text-slate-100">
              Explore Related Software Modules
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/billing-software" className="rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#3478F6] hover:underline">
                Billing Software India
              </Link>
              <Link href="/gst-billing-software" className="rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#3478F6] hover:underline">
                GST Billing Software
              </Link>
              <Link href="/inventory-management-software" className="rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#3478F6] hover:underline">
                Inventory Management
              </Link>
              <Link href="/purchase-management-software" className="rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#3478F6] hover:underline">
                Purchase Management
              </Link>
              <Link href="/business-reports" className="rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#3478F6] hover:underline">
                Business Reports
              </Link>
            </div>
          </div>

          <div className="mt-10 rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-[#F4F8FF] dark:bg-slate-900 p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold">Ready to try Mera Vyapar?</h2>
              <p className="text-xs text-[#667085] dark:text-slate-400 mt-1">
                Start your 7-day free trial for billing, GST & inventory management.
              </p>
            </div>
            <Link
              href="/signup"
              className="rounded-xl bg-[#3478F6] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              Start Free Trial
            </Link>
          </div>

          {related.length > 0 && (
            <div className="mt-12 pt-8 border-t border-[#EAECF0] dark:border-slate-800">
              <h2 className="text-lg font-bold mb-4">Related Guides</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {related.map((r) => (
                  <Link
                    key={String(r.id)}
                    href={`/blog/${String(r.slug)}`}
                    className="rounded-xl border border-[#EAECF0] dark:border-slate-800 p-4 hover:border-[#3478F6]"
                  >
                    <p className="text-sm font-bold">{String(r.title)}</p>
                    <p className="text-xs text-[#667085] mt-1 line-clamp-2">
                      {String(r.excerpt)}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="mt-8">
            <Link
              href="/blog"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3478F6]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to All Guides
            </Link>
          </div>
        </article>
      </main>
      <Footer />
    </>
  );
}

export default function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-sm text-[#667085]">
          Loading article...
        </div>
      }
    >
      <BlogPostContent params={params} />
    </Suspense>
  );
}
