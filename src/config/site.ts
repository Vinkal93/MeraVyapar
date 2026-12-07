export interface NavItem {
  label: string;
  href: string;
}

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  icon: "cart" | "package" | "boxes" | "chart" | "users" | "cloud";
  accentBg: string;
  accentColor: string;
}

export interface PricingPlan {
  id: "free" | "pro" | "enterprise";
  name: string;
  subtitle: string;
  price: string;
  period: string;
  popular?: boolean;
  features: string[];
  ctaLabel: string;
  ctaHref: string;
}

export const SITE_CONFIG = {
  name: "Mera Vyapar",
  tagline: "Sab Kuch, Ek Software Mein",
  badge: "India's Advanced Business Management Software",
  description:
    "All-in-one business management, GST billing, inventory control, purchase tracking, and financial reporting software built for Indian retail shops, wholesalers, distributors, and supermarkets.",
  url: "https://vyapar.sbci.online",
  demoVideoUrl: null as string | null,
  routes: {
    home: "/",
    login: "/login",
    signup: "/signup",
    features: "/features",
    support: "/support",
    privacy: "/privacy",
    terms: "/terms",
  },
  navItems: [
    { label: "Home", href: "/#home" },
    { label: "Features", href: "/#features" },
    { label: "Pricing", href: "/#pricing" },
    { label: "About", href: "/#about" },
    { label: "Support", href: "/support" },
  ] satisfies NavItem[],
  heroTrustBadges: [
    "Free Plan Available",
    "Quick Cloud Setup",
    "Dedicated Support",
  ],
  businessCategories: [
    { label: "Retail Shops", icon: "store" as const },
    { label: "Wholesalers", icon: "warehouse" as const },
    { label: "Distributors", icon: "truck" as const },
    { label: "Supermarkets", icon: "shoppingCart" as const },
    { label: "Small Businesses", icon: "briefcase" as const },
    { label: "and More...", icon: "sparkles" as const },
  ],
  features: [
    {
      id: "sales-billing",
      title: "Sales & Billing",
      description: "Fast & easy billing with applicable GST support.",
      icon: "cart",
      accentBg: "bg-[#EAF1FF]",
      accentColor: "text-[#3978F6]",
    },
    {
      id: "purchase-management",
      title: "Purchase Management",
      description: "Track purchases, supplier invoices & records effortlessly.",
      icon: "package",
      accentBg: "bg-[#FFF4E5]",
      accentColor: "text-[#E68A1E]",
    },
    {
      id: "inventory-control",
      title: "Inventory Control",
      description: "Real-time stock visibility and inventory management.",
      icon: "boxes",
      accentBg: "bg-[#E9F9F1]",
      accentColor: "text-[#20B47A]",
    },
    {
      id: "powerful-reports",
      title: "Powerful Reports",
      description: "Analyze sales, purchases, stock & business performance.",
      icon: "chart",
      accentBg: "bg-[#F0EEFF]",
      accentColor: "text-[#6D5AE6]",
    },
    {
      id: "customer-management",
      title: "Customer Management",
      description: "Maintain customer details, balances & history in one place.",
      icon: "users",
      accentBg: "bg-[#EAF1FF]",
      accentColor: "text-[#3978F6]",
    },
    {
      id: "cloud-access",
      title: "Cloud Access",
      description: "Access your business information from supported devices.",
      icon: "cloud",
      accentBg: "bg-[#F0EEFF]",
      accentColor: "text-[#5B67E8]",
    },
  ] satisfies FeatureItem[],
  growthBenefits: [
    "Easy to Use Interface",
    "Secure & Reliable",
    "Advanced Analytics",
    "Regular Updates",
  ],
  growthHighlights: [
    {
      title: "GST-Ready Workflows",
      subtitle: "Structured invoices & tax summaries",
      icon: "shield" as const,
    },
    {
      title: "Real-Time Stock Sync",
      subtitle: "Automatic updates on every bill",
      icon: "layers" as const,
    },
    {
      title: "Multi-Device Access",
      subtitle: "Desktop & mobile browser ready",
      icon: "smartphone" as const,
    },
  ],
  pricingPlans: [
    {
      id: "free",
      name: "Free Plan",
      subtitle: "For small businesses",
      price: "₹0",
      period: "/ Lifetime",
      features: ["Basic Billing", "Inventory Access", "Limited Reports"],
      ctaLabel: "Get Started",
      ctaHref: "/signup?plan=free",
    },
    {
      id: "pro",
      name: "Pro Plan",
      subtitle: "For growing businesses",
      price: "₹499",
      period: "/ Month",
      popular: true,
      features: [
        "Advanced Reports",
        "GST Ready Billing",
        "Multi-User Access",
      ],
      ctaLabel: "Start Free Trial",
      ctaHref: "/signup?plan=pro",
    },
    {
      id: "enterprise",
      name: "Enterprise Plan",
      subtitle: "For large businesses",
      price: "Custom Pricing",
      period: "",
      features: [
        "Dedicated Support",
        "Custom Features",
        "Priority Assistance",
      ],
      ctaLabel: "Contact Us",
      ctaHref: "/support?topic=enterprise",
    },
  ] satisfies PricingPlan[],
} as const;
