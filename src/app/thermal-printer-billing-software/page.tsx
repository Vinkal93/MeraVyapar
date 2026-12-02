import type { Metadata } from "next";
import { SeoLandingTemplate } from "@/components/seo/seo-landing-template";
import { SEO_LANDING_PAGES } from "@/config/seo-pages";
import { buildPageMetadata } from "@/lib/seo-engine";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("/thermal-printer-billing-software");
}

export default function Page() {
  return <SeoLandingTemplate spec={SEO_LANDING_PAGES["/thermal-printer-billing-software"]} />;
}
