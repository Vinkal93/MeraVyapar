import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Globe } from "lucide-react";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import {
  buildBreadcrumbSchema,
  buildPageMetadata,
  buildSoftwareApplicationSchema,
} from "@/lib/seo-engine";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("/hi");
}

export default function HindiLandingPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      buildSoftwareApplicationSchema(),
      buildBreadcrumbSchema([
        { name: "Home", path: "/" },
        { name: "हिन्दी (Hindi)", path: "/hi" },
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
      <main className="flex-1 bg-white dark:bg-[#0b1120] text-[#171C31] dark:text-slate-100 py-14 sm:py-20">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF1FF] dark:bg-blue-950/60 px-3.5 py-1 text-xs font-semibold text-[#3478F6]">
              <Globe className="h-3.5 w-3.5" />
              हिन्दी / Hinglish
            </span>
            <Link
              href="/"
              className="text-xs font-semibold text-[#3478F6] hover:underline"
            >
              Switch to English (/) →
            </Link>
          </div>

          <div className="max-w-3xl">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Mera Vyapar — सब कुछ, एक सॉफ्टवेयर में
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[#475467] dark:text-slate-300 leading-relaxed">
              भारतीय रिटेल दुकानों, किराना स्टोर्स, होलसेलर्स और मल्टी-ब्रांच व्यापार के लिए बना सरल क्लाउड बिलिंग, GST, स्टॉक और अकाउंटिंग सॉफ्टवेयर।
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-6 py-3 text-sm font-semibold text-white hover:bg-[#2563EB]"
              >
                7-Day Free Trial शुरू करें
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/pricing"
                className="rounded-xl border border-[#D0D5DD] dark:border-slate-700 px-5 py-3 text-sm font-semibold"
              >
                प्लान देखें (₹499 / ₹999)
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              "तेज़ GST और Non-GST बिलिंग (PDF डाउनलोड सहित)",
              "रियल-टाइम स्टॉक और कम-स्टॉक अलर्ट",
              "Cash, UPI, Card और Bank अकाउंट ऑटो-अपडेट",
              "ग्राहक उधार (Credit) और सप्लायर खाता",
              "बारकोड स्कैनर और थर्मल प्रिंटर सपोर्ट",
              "GSTR-1, GSTR-3B और मुनाफा-नुकसान रिपोर्ट",
            ].map((item) => (
              <div
                key={item}
                className="flex items-start gap-3 rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-[#F9FAFB] dark:bg-slate-900 p-4 text-sm font-medium"
              >
                <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
