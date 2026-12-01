import { CtaSection } from "@/components/cta-section";
import { FeaturesSection } from "@/components/features-section";
import { Footer } from "@/components/footer";
import { GrowthSection } from "@/components/growth-section";
import { HeroSection } from "@/components/hero-section";
import { Navbar } from "@/components/navbar";
import { PricingSection } from "@/components/pricing-section";
import { TrustedCategories } from "@/components/trusted-categories";
import { SITE_CONFIG } from "@/config/site";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.url,
    },
    {
      "@type": "WebSite",
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.url,
    },
    {
      "@type": "SoftwareApplication",
      name: SITE_CONFIG.name,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: SITE_CONFIG.description,
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <TrustedCategories />
        <FeaturesSection />
        <GrowthSection />
        <PricingSection />
        <CtaSection />
      </main>
      <Footer />
    </>
  );
}
