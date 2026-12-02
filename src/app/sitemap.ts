import type { MetadataRoute } from "next";
import { getDb } from "@/lib/db";
import {
  ensureSeoCatalogSeeded,
  getSiteUrl,
  isProductionIndexable,
} from "@/lib/seo-engine";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!isProductionIndexable()) {
    return [];
  }

  ensureSeoCatalogSeeded();
  const db = getDb();
  const siteUrl = getSiteUrl();

  const pages = db
    .prepare(
      "SELECT slug, updated_at FROM seo_pages WHERE robots_index = 1 AND content_status = 'published' ORDER BY slug ASC"
    )
    .all() as Array<{ slug: string; updated_at: string }>;

  const posts = db
    .prepare(
      "SELECT slug, updated_at FROM seo_blog_posts WHERE status = 'published' ORDER BY published_at DESC"
    )
    .all() as Array<{ slug: string; updated_at: string }>;

  const entries: MetadataRoute.Sitemap = pages.map((p) => ({
    url: `${siteUrl}${p.slug === "/" ? "" : p.slug}`,
    lastModified: p.updated_at ? new Date(p.updated_at) : new Date(),
    changeFrequency: p.slug === "/" ? "weekly" : "monthly",
    priority: p.slug === "/" ? 1.0 : p.slug.startsWith("/solutions/") ? 0.7 : 0.85,
  }));

  for (const post of posts) {
    entries.push({
      url: `${siteUrl}/blog/${post.slug}`,
      lastModified: post.updated_at ? new Date(post.updated_at) : new Date(),
      changeFrequency: "monthly",
      priority: 0.75,
    });
  }

  return entries;
}
