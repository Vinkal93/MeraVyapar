import type { Metadata } from "next";
import { CtaSection } from "@/components/cta-section";
import { FeaturesSection } from "@/components/features-section";
import { Footer } from "@/components/footer";
import { GrowthSection } from "@/components/growth-section";
import { HeroSection } from "@/components/hero-section";
import { Navbar } from "@/components/navbar";
import { PricingSection } from "@/components/pricing-section";
import { HomeSeoSections, HOME_FAQS } from "@/components/home-seo-sections";
import { TrustedCategories } from "@/components/trusted-categories";
import {
  buildFaqSchema,
  buildOrganizationSchema,
  buildPageMetadata,
  buildSoftwareApplicationSchema,
  buildWebSiteSchema,
} from "@/lib/seo-engine";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("/");
}

export default function HomePage() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      buildOrganizationSchema(),
      buildWebSiteSchema(),
      buildSoftwareApplicationSchema(),
      buildFaqSchema(HOME_FAQS),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <TrustedCategories />
        <FeaturesSection />
        <GrowthSection />
        <PricingSection />
        <HomeSeoSections />
        <CtaSection />
      </main>
      <Footer />
    </>
  );
}
