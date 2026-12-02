import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { DownloadClient } from "@/components/pwa/download-client";
import { buildBreadcrumbSchema, buildPageMetadata } from "@/lib/seo-engine";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("/download", {
    title: "Download Mera Vyapar App (PWA) — Windows, Mac, Android & iOS",
    description:
      "Install Mera Vyapar as a Desktop or Mobile PWA app for Windows, macOS, Android, and iPhone/iPad. Fast billing, GST & inventory anywhere.",
    canonicalPath: "/download",
  });
}

export default function DownloadPage() {
  const jsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Download App", path: "/download" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />
      <main className="flex-1 bg-white dark:bg-[#0b1120] py-12 sm:py-16">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <DownloadClient />
        </div>
      </main>
      <Footer />
    </>
  );
}
