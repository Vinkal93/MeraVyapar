import type { MetadataRoute } from "next";
import {
  getSiteUrl,
  isProductionIndexable,
  PRIVATE_DISALLOW_PATHS,
} from "@/lib/seo-engine";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  if (!isProductionIndexable()) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_DISALLOW_PATHS,
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
