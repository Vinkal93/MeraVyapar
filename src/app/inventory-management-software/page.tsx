import type { Metadata } from "next";
import { SeoLandingTemplate } from "@/components/seo/seo-landing-template";
import { SEO_LANDING_PAGES } from "@/config/seo-pages";
import { buildPageMetadata } from "@/lib/seo-engine";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("/inventory-management-software");
}

export default function Page() {
  return <SeoLandingTemplate spec={SEO_LANDING_PAGES["/inventory-management-software"]} />;
}
