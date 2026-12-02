import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PortalAuthSelector } from "@/components/auth/portal-auth-selector";
import { BrandLogo } from "@/components/brand-logo";
import { CopyrightYear } from "@/components/copyright-year";
import { SITE_CONFIG } from "@/config/site";
import { getSessionContext } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Login",
  description: "Sign in to your Mera Vyapar business management workspace.",
};

async function RedirectIfAuthenticated() {
  const session = await getSessionContext();
  if (session) redirect("/dashboard");
  return null;
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[#F7F9FF] flex flex-col justify-between px-4 py-8 sm:px-6">
      <Suspense fallback={null}>
        <RedirectIfAuthenticated />
      </Suspense>

      <div className="mx-auto w-full max-w-[1240px] flex items-center justify-between">
        <BrandLogo href="/" />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#68738A] hover:text-[#171C31]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Home
        </Link>
      </div>

      <main className="mx-auto my-10 w-full max-w-md rounded-3xl border border-[#E8ECF4] bg-white p-7 sm:p-9 shadow-[0_18px_45px_rgba(23,28,49,0.06)]">
        <h1 className="text-2xl font-extrabold text-[#171C31]">
          Welcome back
        </h1>
        <p className="mt-1.5 text-sm text-[#68738A]">
          Sign in to access your {SITE_CONFIG.name} dashboard.
        </p>

        <PortalAuthSelector />
      </main>

      <p className="text-center text-xs text-[#68738A]">
        &copy; <CopyrightYear /> {SITE_CONFIG.name}
      </p>
    </div>
  );
}
