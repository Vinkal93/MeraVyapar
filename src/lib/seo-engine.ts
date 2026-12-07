import crypto from "node:crypto";
import type { Metadata } from "next";
import {
  INITIAL_BLOG_POSTS,
  INITIAL_KEYWORD_MAP,
  SEO_LANDING_PAGES,
} from "@/config/seo-pages";
import { BUSINESS_SOLUTIONS } from "@/config/solutions";
import { getDb } from "./db";
import { recordPlatformAudit } from "./su-control-service";

export const GOOGLE_SITE_VERIFICATION_TOKEN =
  "zZHJ9sQqwYwYL1UpsI5ZZK3dUZlBoomo5LdBR7KVJd8";

export const PRIVATE_DISALLOW_PATHS = [
  "/api/",
  "/dashboard",
  "/sales",
  "/purchase",
  "/inventory",
  "/customers",
  "/suppliers",
  "/accounts",
  "/reports",
  "/gst-tax",
  "/transactions",
  "/company",
  "/settings",
  "/profile",
  "/onboarding",
  "/login",
  "/signup",
  "/forgot-password",
  "/verify-email",
  "/su",
  "/dues",
  "/follow-ups",
  "/plans",
  "/verify/",
];

export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    "https://vyapar.sbci.online";
  return raw.replace(/\/+$/, "");
}

export function isProductionIndexable(): boolean {
  if (process.env.SEO_NOINDEX === "1") return false;
  if (process.env.VERCEL_ENV === "preview") return false;
  return true;
}

export function ensureSeoCatalogSeeded(): void {
  const db = getDb();

  const insertPage = db.prepare(
    `INSERT OR IGNORE INTO seo_pages (
       id, slug, title, description, canonical_url, robots_index, robots_follow,
       og_title, og_description, focus_keyword, secondary_keywords, schema_type,
       content_status, h1_text
     ) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, 'published', ?)`
  );

  // Homepage & core public routes
  const corePages = [
    {
      slug: "/",
      title: "Mera Vyapar – GST Billing, Inventory & Business Management Software",
      description:
        "Manage billing, GST invoices, sales, purchases, inventory, customers, suppliers and business reports with Mera Vyapar. Simplify your business management with one powerful software.",
      focus: "Billing Software India",
      secondary:
        "GST Billing Software, Business Management Software, Inventory Management Software, Billing Software for Small Business, Retail Billing Software, Online Billing Software",
      schema: "SoftwareApplication",
      h1: "Complete Billing, GST & Inventory Management Software for Indian Businesses",
    },
    {
      slug: "/features",
      title: "Features — Billing, GST, Inventory & Accounting | Mera Vyapar",
      description:
        "Explore Mera Vyapar features: GST billing, purchase management, inventory control, double-entry accounts, customer ledgers, and cloud access.",
      focus: "Billing Software Features",
      secondary: "GST billing, Inventory control, Double-entry accounting",
      schema: "WebPage",
      h1: "Everything you need to run your vyapar smoothly",
    },
    {
      slug: "/solutions",
      title: "Business Solutions by Industry | Mera Vyapar",
      description:
        "Discover tailored billing, inventory, and multi-branch workflows for retail shops, wholesalers, distributors, supermarkets, and factories.",
      focus: "Retail Business Solutions",
      secondary: "Wholesalers, Distributors, Supermarkets",
      schema: "CollectionPage",
      h1: "Solutions Built for Every Indian Business",
    },
    {
      slug: "/blog",
      title: "Business, GST & Billing Software Guides — Blog | Mera Vyapar",
      description:
        "Practical guides on GST billing, inventory management, barcode billing, and small business accounting for Indian shopkeepers.",
      focus: "Billing Software Guides",
      secondary: "GST Guides, Inventory Best Practices",
      schema: "Blog",
      h1: "Mera Vyapar Guides & Resources",
    },
    {
      slug: "/hi",
      title: "Mera Vyapar (हिन्दी) — बिलिंग, GST और इन्वेंटरी सॉफ्टवेयर",
      description:
        "Mera Vyapar के साथ GST बिलिंग, स्टॉक मैनेजमेंट, ग्राहक खाता, सप्लायर और मुनाफा एक ही क्लाउड सॉफ्टवेयर में संभालें।",
      focus: "GST Billing Software Hindi",
      secondary: "Dukaan billing app, Kirana billing software Hindi",
      schema: "SoftwareApplication",
      h1: "Mera Vyapar — सब कुछ, एक सॉफ्टवेयर में",
    },
    {
      slug: "/support",
      title: "Support & Help Desk | Mera Vyapar",
      description:
        "Reach Mera Vyapar customer support for onboarding, GST setup, and billing assistance.",
      focus: "Mera Vyapar Support",
      secondary: "Customer help desk",
      schema: "WebPage",
      h1: "Mera Vyapar Support",
    },
    {
      slug: "/privacy",
      title: "Privacy Policy | Mera Vyapar",
      description:
        "Read how Mera Vyapar protects business, customer, and financial data with strict tenant isolation.",
      focus: "Privacy Policy",
      secondary: "Data protection",
      schema: "WebPage",
      h1: "Privacy Policy",
    },
    {
      slug: "/terms",
      title: "Terms of Service | Mera Vyapar",
      description:
        "Review the terms of service governing the use of Mera Vyapar SaaS billing and business management software.",
      focus: "Terms of Service",
      secondary: "SaaS agreement",
      schema: "WebPage",
      h1: "Terms of Service",
    },
    {
      slug: "/download",
      title: "Download Mera Vyapar App (PWA) — Windows, Mac, Android & iOS",
      description:
        "Install Mera Vyapar as a Desktop or Mobile PWA app for Windows, macOS, Android, and iPhone/iPad. Fast billing, GST & inventory anywhere.",
      focus: "Mera Vyapar App Download",
      secondary: "Mera Vyapar PWA, Desktop Billing App, Mobile Billing App",
      schema: "SoftwareApplication",
      h1: "Install Mera Vyapar on Windows, Mac, Android & iOS",
    },
  ];

  for (const p of corePages) {
    insertPage.run(
      `sp_${crypto.createHash("md5").update(p.slug).digest("hex").slice(0, 12)}`,
      p.slug,
      p.title,
      p.description,
      p.slug,
      p.title,
      p.description,
      p.focus,
      p.secondary,
      p.schema,
      p.h1
    );
  }

  // Ensure homepage metadata reflects the latest primary SEO title/H1 if still on legacy default
  db.prepare(
    `UPDATE seo_pages
     SET title = ?, description = ?, og_title = ?, og_description = ?,
         focus_keyword = ?, secondary_keywords = ?, h1_text = ?, updated_at = datetime('now')
     WHERE slug = '/' AND title = 'Mera Vyapar — Billing, GST & Inventory Management Software'`
  ).run(
    corePages[0].title,
    corePages[0].description,
    corePages[0].title,
    corePages[0].description,
    corePages[0].focus,
    corePages[0].secondary,
    corePages[0].h1
  );

  for (const spec of Object.values(SEO_LANDING_PAGES)) {
    insertPage.run(
      `sp_${crypto.createHash("md5").update(spec.slug).digest("hex").slice(0, 12)}`,
      spec.slug,
      spec.title,
      spec.description,
      spec.slug,
      spec.title,
      spec.description,
      spec.focusKeyword,
      spec.secondaryKeywords,
      "SoftwareApplication",
      spec.h1
    );
  }

  db.prepare(
    `UPDATE seo_pages
     SET title = 'Industries We Serve — Retail, Wholesale & Kirana | Mera Vyapar',
         og_title = 'Industries We Serve — Retail, Wholesale & Kirana | Mera Vyapar',
         updated_at = datetime('now')
     WHERE slug = '/industries' AND length(title) > 70`
  ).run();

  db.prepare(
    `UPDATE seo_pages
     SET title = 'Billing Software Comparison — Cloud vs Desktop | Mera Vyapar',
         og_title = 'Billing Software Comparison — Cloud vs Desktop | Mera Vyapar',
         updated_at = datetime('now')
     WHERE slug = '/compare' AND length(title) > 70`
  ).run();

  for (const sol of BUSINESS_SOLUTIONS) {
    const slug = `/solutions/${sol.slug}`;
    const title = `${sol.title} | Mera Vyapar`;
    insertPage.run(
      `sp_${crypto.createHash("md5").update(slug).digest("hex").slice(0, 12)}`,
      slug,
      title,
      sol.description,
      slug,
      title,
      sol.description,
      sol.shortLabel,
      sol.highlights.slice(0, 2).join(", "),
      "WebPage",
      sol.title
    );
  }

  const kwCount = (
    db.prepare("SELECT COUNT(*) as c FROM seo_keyword_map").get() as { c: number }
  ).c;
  if (kwCount === 0) {
    const insKw = db.prepare(
      `INSERT INTO seo_keyword_map (id, cluster_name, intent, primary_keyword, secondary_keywords, target_url)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const kw of INITIAL_KEYWORD_MAP) {
      insKw.run(
        `kw_${crypto.randomUUID().slice(0, 10)}`,
        kw.cluster_name,
        kw.intent,
        kw.primary_keyword,
        kw.secondary_keywords,
        kw.target_url
      );
    }
  }

  const insPost = db.prepare(
    `INSERT OR IGNORE INTO seo_blog_posts (
       id, slug, title, excerpt, content_md, author_name, category, tags_json,
       seo_title, seo_description, canonical_url, status
     ) VALUES (?, ?, ?, ?, ?, 'Mera Vyapar Editorial Team', ?, ?, ?, ?, ?, 'published')`
  );
  for (const post of INITIAL_BLOG_POSTS) {
    insPost.run(
      `post_${crypto.createHash("md5").update(post.slug).digest("hex").slice(0, 12)}`,
      post.slug,
      post.title,
      post.excerpt,
      post.contentMd,
      post.category,
      JSON.stringify(post.tags),
      post.seoTitle,
      post.seoDescription,
      `/blog/${post.slug}`
    );
  }
}

export function buildPageMetadata(
  slug: string,
  fallback?: {
    title?: string;
    description?: string;
    canonicalPath?: string;
    noindex?: boolean;
    keywords?: string[];
  }
): Metadata {
  ensureSeoCatalogSeeded();
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM seo_pages WHERE slug = ? LIMIT 1")
    .get(slug) as
    | {
        title: string;
        description: string;
        canonical_url: string | null;
        robots_index: number;
        robots_follow: number;
        og_title: string | null;
        og_description: string | null;
        og_image: string | null;
        focus_keyword: string | null;
        secondary_keywords: string | null;
      }
    | undefined;

  const siteUrl = getSiteUrl();
  const title = row?.title || fallback?.title || "Mera Vyapar";
  const description =
    row?.description ||
    fallback?.description ||
    "Billing, GST & Inventory Management Software for Indian Businesses.";
  const canonicalPath = row?.canonical_url || fallback?.canonicalPath || slug;
  const canonicalUrl = canonicalPath.startsWith("http")
    ? canonicalPath
    : `${siteUrl}${canonicalPath.startsWith("/") ? canonicalPath : `/${canonicalPath}`}`;

  const allowIndex =
    isProductionIndexable() &&
    !fallback?.noindex &&
    (row ? Boolean(row.robots_index) : true);
  const allowFollow =
    isProductionIndexable() &&
    !fallback?.noindex &&
    (row ? Boolean(row.robots_follow) : true);

  const ogTitle = row?.og_title || title;
  const ogDescription = row?.og_description || description;
  const ogImage = row?.og_image || `${siteUrl}/opengraph-image`;

  const languages: Record<string, string> | undefined =
    slug === "/" || slug === "/hi"
      ? {
          "en-IN": `${siteUrl}/`,
          "hi-IN": `${siteUrl}/hi`,
          "x-default": `${siteUrl}/`,
        }
      : undefined;

  return {
    title:
      slug === "/" || title.includes("Mera Vyapar")
        ? { absolute: title }
        : title,
    description,
    keywords: row?.focus_keyword
      ? [
          row.focus_keyword,
          ...(row.secondary_keywords
            ? row.secondary_keywords.split(",").map((s) => s.trim())
            : []),
        ]
      : fallback?.keywords,
    alternates: {
      canonical: canonicalUrl,
      ...(languages ? { languages } : {}),
    },
    robots: {
      index: allowIndex,
      follow: allowFollow,
      googleBot: {
        index: allowIndex,
        follow: allowFollow,
      },
    },
    openGraph: {
      type: "website",
      locale: slug === "/hi" ? "hi_IN" : "en_IN",
      url: canonicalUrl,
      siteName: "Mera Vyapar",
      title: ogTitle,
      description: ogDescription,
      images: [{ url: ogImage, width: 1200, height: 630, alt: ogTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [ogImage],
    },
  };
}

export function buildOrganizationSchema() {
  const siteUrl = getSiteUrl();
  return {
    "@type": "Organization",
    "@id": `${siteUrl}/#organization`,
    name: "Mera Vyapar",
    alternateName: "Mera Vyapar Billing & GST Software",
    url: siteUrl,
    logo: {
      "@type": "ImageObject",
      url: `${siteUrl}/icon.svg`,
    },
    areaServed: {
      "@type": "Country",
      name: "India",
    },
    knowsAbout: [
      "GST Billing Software",
      "Inventory Management Software",
      "Double-Entry Accounting",
      "Retail POS Software",
      "Business Reports Software",
    ],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: "support@meravyapar.in",
      availableLanguage: ["English", "Hindi"],
    },
  };
}

export function buildWebSiteSchema() {
  const siteUrl = getSiteUrl();
  return {
    "@type": "WebSite",
    "@id": `${siteUrl}/#website`,
    name: "Mera Vyapar",
    url: siteUrl,
    publisher: { "@id": `${siteUrl}/#organization` },
    inLanguage: ["en-IN", "hi-IN"],
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteUrl}/blog?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildSoftwareApplicationSchema() {
  const siteUrl = getSiteUrl();
  return {
    "@type": "SoftwareApplication",
    "@id": `${siteUrl}/#software`,
    name: "Mera Vyapar",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: siteUrl,
    publisher: { "@id": `${siteUrl}/#organization` },
    inLanguage: ["en-IN", "hi-IN"],
    description:
      "Cloud-based billing, GST invoicing, inventory management, and double-entry accounting software for Indian businesses.",
    featureList: [
      "GST & Non-GST Invoicing (CGST, SGST, IGST, HSN/SAC)",
      "Weighted Average Inventory Costing & Stock Ledger",
      "Purchase Bills, Purchase Orders & Supplier Payables",
      "Customer Ledgers, Receivables & Payment Follow-ups",
      "Profit & Loss, Balance Sheet, Trial Balance & GSTR-1/3B Reports",
    ],
    offers: [
      {
        "@type": "Offer",
        name: "7-Day Free Trial",
        price: "0",
        priceCurrency: "INR",
      },
      {
        "@type": "Offer",
        name: "Starter Plan (Without GST)",
        price: "499",
        priceCurrency: "INR",
      },
      {
        "@type": "Offer",
        name: "Pro Plan (With GST & All Reports)",
        price: "999",
        priceCurrency: "INR",
      },
    ],
  };
}

export function buildBreadcrumbSchema(
  items: Array<{ name: string; path: string }>
) {
  const siteUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.path.startsWith("http")
        ? item.path
        : `${siteUrl}${item.path.startsWith("/") ? item.path : `/${item.path}`}`,
    })),
  };
}

export function buildFaqSchema(faqs: Array<{ q: string; a: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.a,
      },
    })),
  };
}

export function listPublishedBlogPosts(category?: string) {
  ensureSeoCatalogSeeded();
  const db = getDb();
  if (category && category !== "all") {
    return db
      .prepare(
        "SELECT * FROM seo_blog_posts WHERE status = 'published' AND category = ? ORDER BY published_at DESC"
      )
      .all(category) as Array<Record<string, unknown>>;
  }
  return db
    .prepare(
      "SELECT * FROM seo_blog_posts WHERE status = 'published' ORDER BY published_at DESC"
    )
    .all() as Array<Record<string, unknown>>;
}

export function getBlogPostBySlug(slug: string) {
  ensureSeoCatalogSeeded();
  const db = getDb();
  return db
    .prepare("SELECT * FROM seo_blog_posts WHERE slug = ? AND status = 'published' LIMIT 1")
    .get(slug) as Record<string, unknown> | undefined;
}

export function runAutomatedSeoAudit() {
  ensureSeoCatalogSeeded();
  const db = getDb();
  const pages = db.prepare("SELECT * FROM seo_pages").all() as Array<{
    slug: string;
    title: string;
    description: string;
    canonical_url: string | null;
    robots_index: number;
    h1_text: string | null;
    focus_keyword: string | null;
  }>;

  const issues: Array<{
    severity: "critical" | "high" | "medium" | "low";
    slug: string;
    issue: string;
    recommendation: string;
  }> = [];

  const titleMap = new Map<string, string[]>();
  const descMap = new Map<string, string[]>();

  for (const p of pages) {
    if (!p.title?.trim()) {
      issues.push({
        severity: "critical",
        slug: p.slug,
        issue: "Missing SEO title",
        recommendation: "Add a unique descriptive title (50–65 characters).",
      });
    } else {
      const key = p.title.trim().toLowerCase();
      titleMap.set(key, [...(titleMap.get(key) || []), p.slug]);
      if (p.title.length > 70) {
        issues.push({
          severity: "low",
          slug: p.slug,
          issue: `Title exceeds 70 chars (${p.title.length})`,
          recommendation: "Trim title under 65 characters to avoid SERP truncation.",
        });
      }
    }

    if (!p.description?.trim()) {
      issues.push({
        severity: "high",
        slug: p.slug,
        issue: "Missing meta description",
        recommendation: "Write a clear 120–155 character benefit-driven description.",
      });
    } else {
      const key = p.description.trim().toLowerCase();
      descMap.set(key, [...(descMap.get(key) || []), p.slug]);
    }

    if (!p.canonical_url?.trim()) {
      issues.push({
        severity: "high",
        slug: p.slug,
        issue: "Missing canonical URL",
        recommendation: "Set a self-referencing canonical path.",
      });
    }

    if (!p.robots_index) {
      issues.push({
        severity: "high",
        slug: p.slug,
        issue: "Public page marked noindex",
        recommendation: "Enable indexing unless intentionally hidden from search.",
      });
    }

    if (!p.h1_text?.trim()) {
      issues.push({
        severity: "medium",
        slug: p.slug,
        issue: "Missing H1 record",
        recommendation: "Ensure one clear H1 heading is configured.",
      });
    }
  }

  for (const [, slugs] of titleMap.entries()) {
    if (slugs.length > 1) {
      issues.push({
        severity: "critical",
        slug: slugs.join(", "),
        issue: `Duplicate title shared across ${slugs.length} pages`,
        recommendation: "Make each page title unique.",
      });
    }
  }

  for (const [, slugs] of descMap.entries()) {
    if (slugs.length > 1) {
      issues.push({
        severity: "high",
        slug: slugs.join(", "),
        issue: `Duplicate meta description shared across ${slugs.length} pages`,
        recommendation: "Write distinct meta descriptions for each page.",
      });
    }
  }

  return {
    totalPages: pages.length,
    indexablePages: pages.filter((p) => p.robots_index === 1).length,
    criticalCount: issues.filter((i) => i.severity === "critical").length,
    highCount: issues.filter((i) => i.severity === "high").length,
    mediumCount: issues.filter((i) => i.severity === "medium").length,
    lowCount: issues.filter((i) => i.severity === "low").length,
    issues,
  };
}

export function getSeoDashboardData() {
  ensureSeoCatalogSeeded();
  const db = getDb();
  const pages = db
    .prepare("SELECT * FROM seo_pages ORDER BY slug ASC")
    .all() as Array<Record<string, unknown>>;
  const redirects = db
    .prepare("SELECT * FROM seo_redirects ORDER BY created_at DESC")
    .all() as Array<Record<string, unknown>>;
  const blogPosts = db
    .prepare("SELECT * FROM seo_blog_posts ORDER BY updated_at DESC")
    .all() as Array<Record<string, unknown>>;
  const keywords = db
    .prepare("SELECT * FROM seo_keyword_map ORDER BY cluster_name ASC")
    .all() as Array<Record<string, unknown>>;
  const audit = runAutomatedSeoAudit();

  return {
    siteUrl: getSiteUrl(),
    isProductionIndexable: isProductionIndexable(),
    verificationToken: GOOGLE_SITE_VERIFICATION_TOKEN,
    pages,
    redirects,
    blogPosts,
    keywords,
    audit,
  };
}

export function saveSeoPageMeta(
  actorEmail: string,
  input: {
    slug: string;
    title: string;
    description: string;
    canonical_url?: string;
    robots_index?: boolean;
    robots_follow?: boolean;
    og_title?: string;
    og_description?: string;
    og_image?: string;
    focus_keyword?: string;
    secondary_keywords?: string;
    schema_type?: string;
    content_status?: string;
  }
) {
  ensureSeoCatalogSeeded();
  const db = getDb();
  const slug = input.slug.trim();
  if (!slug.startsWith("/")) {
    throw new Error("Page slug must start with '/'.");
  }
  if (!input.title.trim() || !input.description.trim()) {
    throw new Error("SEO title and meta description are required.");
  }
  const id = `sp_${crypto.createHash("md5").update(slug).digest("hex").slice(0, 12)}`;
  db.prepare(
    `INSERT INTO seo_pages (
       id, slug, title, description, canonical_url, robots_index, robots_follow,
       og_title, og_description, og_image, focus_keyword, secondary_keywords,
       schema_type, content_status, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(slug) DO UPDATE SET
       title = excluded.title,
       description = excluded.description,
       canonical_url = excluded.canonical_url,
       robots_index = excluded.robots_index,
       robots_follow = excluded.robots_follow,
       og_title = excluded.og_title,
       og_description = excluded.og_description,
       og_image = excluded.og_image,
       focus_keyword = excluded.focus_keyword,
       secondary_keywords = excluded.secondary_keywords,
       schema_type = excluded.schema_type,
       content_status = excluded.content_status,
       updated_at = datetime('now')`
  ).run(
    id,
    slug,
    input.title.trim(),
    input.description.trim(),
    input.canonical_url?.trim() || slug,
    input.robots_index === false ? 0 : 1,
    input.robots_follow === false ? 0 : 1,
    input.og_title?.trim() || input.title.trim(),
    input.og_description?.trim() || input.description.trim(),
    input.og_image?.trim() || null,
    input.focus_keyword?.trim() || null,
    input.secondary_keywords?.trim() || null,
    input.schema_type?.trim() || "SoftwareApplication",
    input.content_status?.trim() || "published"
  );

  recordPlatformAudit(db, {
    actorEmail,
    action: "SEO Page Metadata Updated",
    targetType: "seo_page",
    targetId: slug,
    afterState: input,
  });
}

export function saveSeoRedirect(
  actorEmail: string,
  input: {
    source_path: string;
    target_path: string;
    status_code?: number;
    is_active?: boolean;
  }
) {
  const db = getDb();
  const source = input.source_path.trim();
  const target = input.target_path.trim();
  if (!source.startsWith("/") || !target.startsWith("/")) {
    throw new Error("Source and target paths must start with '/'.");
  }
  if (source === target) {
    throw new Error("Redirect source and target cannot be identical.");
  }
  db.prepare(
    `INSERT INTO seo_redirects (id, source_path, target_path, status_code, is_active)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(source_path) DO UPDATE SET
       target_path = excluded.target_path,
       status_code = excluded.status_code,
       is_active = excluded.is_active`
  ).run(
    `red_${crypto.randomUUID().slice(0, 10)}`,
    source,
    target,
    Number(input.status_code || 301),
    input.is_active === false ? 0 : 1
  );
  recordPlatformAudit(db, {
    actorEmail,
    action: "SEO Redirect Saved",
    targetType: "seo_redirect",
    targetId: source,
    afterState: input,
  });
}

export function deleteSeoRedirect(actorEmail: string, id: string) {
  const db = getDb();
  db.prepare("DELETE FROM seo_redirects WHERE id = ?").run(id);
  recordPlatformAudit(db, {
    actorEmail,
    action: "SEO Redirect Deleted",
    targetType: "seo_redirect",
    targetId: id,
  });
}

export function saveSeoBlogPost(
  actorEmail: string,
  input: {
    id?: string;
    slug: string;
    title: string;
    excerpt: string;
    content_md: string;
    category?: string;
    tags?: string[];
    seo_title?: string;
    seo_description?: string;
    status?: string;
  }
) {
  const db = getDb();
  const slug = input.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug || !input.title.trim() || !input.content_md.trim()) {
    throw new Error("Blog slug, title, and content are required.");
  }
  const id = input.id || `post_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO seo_blog_posts (
       id, slug, title, excerpt, content_md, category, tags_json,
       seo_title, seo_description, canonical_url, status, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(slug) DO UPDATE SET
       title = excluded.title,
       excerpt = excluded.excerpt,
       content_md = excluded.content_md,
       category = excluded.category,
       tags_json = excluded.tags_json,
       seo_title = excluded.seo_title,
       seo_description = excluded.seo_description,
       status = excluded.status,
       updated_at = datetime('now')`
  ).run(
    id,
    slug,
    input.title.trim(),
    input.excerpt.trim() || input.title.trim(),
    input.content_md.trim(),
    input.category?.trim() || "Billing Software Guides",
    JSON.stringify(input.tags || []),
    input.seo_title?.trim() || `${input.title.trim()} | Mera Vyapar`,
    input.seo_description?.trim() || input.excerpt.trim(),
    `/blog/${slug}`,
    input.status || "published"
  );
  recordPlatformAudit(db, {
    actorEmail,
    action: "SEO Blog Post Saved",
    targetType: "seo_blog_post",
    targetId: slug,
  });
}

export function saveSeoKeywordMapping(
  actorEmail: string,
  input: {
    cluster_name: string;
    intent: string;
    primary_keyword: string;
    secondary_keywords: string;
    target_url: string;
  }
) {
  const db = getDb();
  if (!input.primary_keyword.trim() || !input.target_url.trim()) {
    throw new Error("Primary keyword and target URL are required.");
  }
  db.prepare(
    `INSERT INTO seo_keyword_map (id, cluster_name, intent, primary_keyword, secondary_keywords, target_url)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    `kw_${crypto.randomUUID().slice(0, 10)}`,
    input.cluster_name.trim() || "General",
    input.intent.trim() || "commercial",
    input.primary_keyword.trim(),
    input.secondary_keywords.trim(),
    input.target_url.trim()
  );
  recordPlatformAudit(db, {
    actorEmail,
    action: "SEO Keyword Mapping Added",
    targetType: "seo_keyword_map",
    targetId: input.target_url,
    afterState: input,
  });
}
