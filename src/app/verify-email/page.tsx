"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { sendEmailVerification } from "firebase/auth";
import { ArrowRight, CheckCircle2, MailCheck, RefreshCw } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { CopyrightYear } from "@/components/copyright-year";
import { SITE_CONFIG } from "@/config/site";
import { firebaseAuth } from "@/lib/firebase-client";

export default function VerifyEmailPage() {
  const router = useRouter();
  const [cooldown, setCooldown] = useState(0);
  const [verified, setVerified] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function handleCheckVerified() {
    const user = firebaseAuth.currentUser;
    if (!user) {
      router.push("/onboarding");
      return;
    }
    await user.reload();
    if (user.emailVerified) {
      setVerified(true);
      setMessage("Email verified successfully!");
    } else {
      setMessage("Still pending verification. Please click the link in your inbox.");
    }
  }

  async function handleResend() {
    const user = firebaseAuth.currentUser;
    if (!user || cooldown > 0) return;
    await sendEmailVerification(user);
    setCooldown(60);
    setMessage("Verification email sent again.");
  }

  return (
    <div className="min-h-screen bg-[#F7F9FF] flex flex-col justify-between px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-[1240px] items-center justify-between">
        <BrandLogo href="/" />
        <Link href="/onboarding" className="text-sm font-semibold text-[#3978F6] hover:underline">
          Continue to Setup →
        </Link>
      </div>

      <main className="mx-auto my-10 w-full max-w-md rounded-3xl border border-[#E8ECF4] bg-white p-7 sm:p-9 shadow-[0_18px_45px_rgba(23,28,49,0.06)]">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#3978F6]">
          {verified ? <CheckCircle2 className="h-6 w-6 text-[#10B981]" /> : <MailCheck className="h-6 w-6" />}
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-[#171C31]">
          {verified ? "Email Verified" : "Verify Your Email"}
        </h1>
        <p className="mt-1.5 text-sm text-[#68738A]">
          We sent a verification link to your email address. Verify your inbox to secure your business workspace.
        </p>

        {message && (
          <div className="mt-4 rounded-xl border border-[#EAECF0] bg-[#F7F9FF] px-3.5 py-2.5 text-xs font-medium text-[#172033]">
            {message}
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={() => void handleCheckVerified()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#171C31] px-5 text-sm font-semibold text-white hover:bg-[#252C49] cursor-pointer"
          >
            <span>I&apos;ve Verified — Check Status</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={cooldown > 0}
            onClick={() => void handleResend()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#DCE3F0] bg-white px-5 text-sm font-semibold text-[#171C31] hover:bg-[#F7F9FF] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            <span>{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Verification Email"}</span>
          </button>
          <Link
            href="/onboarding"
            className="block pt-1 text-center text-xs font-semibold text-[#3978F6] hover:underline"
          >
            Proceed to Business Onboarding →
          </Link>
        </div>
      </main>

      <p className="text-center text-xs text-[#68738A]">
        &copy; <CopyrightYear /> {SITE_CONFIG.name}
      </p>
    </div>
  );
}
