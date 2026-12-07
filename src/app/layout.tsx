import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { SITE_CONFIG } from "@/config/site";
import {
  getSiteUrl,
  GOOGLE_SITE_VERIFICATION_TOKEN,
  isProductionIndexable,
} from "@/lib/seo-engine";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

const siteUrl = getSiteUrl();
const indexable = isProductionIndexable();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: SITE_CONFIG.name,
  creator: SITE_CONFIG.name,
  publisher: SITE_CONFIG.name,
  category: "Business & Accounting Software",
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  title: {
    default: `${SITE_CONFIG.name} — Billing, GST & Inventory Management Software`,
    template: `%s | ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  verification: {
    google: GOOGLE_SITE_VERIFICATION_TOKEN,
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: SITE_CONFIG.name,
    title: `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`,
    description: SITE_CONFIG.description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`,
    description: SITE_CONFIG.description,
  },
  robots: {
    index: indexable,
    follow: indexable,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('mv_theme')==='dark'){document.documentElement.classList.add('dark');}if('serviceWorker'in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){});});}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-white text-[#171C31] selection:bg-[#EAF1FF] selection:text-[#3978F6] dark:bg-[#0b1120] dark:text-[#f1f5f9]">
        {children}
      </body>
    </html>
  );
}
