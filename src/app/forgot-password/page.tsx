"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import { ArrowLeft, CheckCircle2, Mail, Send } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { CopyrightYear } from "@/components/copyright-year";
import { SITE_CONFIG } from "@/config/site";
import { firebaseAuth } from "@/lib/firebase-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || cooldown > 0) return;
    setLoading(true);
    setError(null);
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim());
      setSent(true);
      setCooldown(60);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send password reset email."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F9FF] flex flex-col justify-between px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-[1240px] items-center justify-between">
        <BrandLogo href="/" />
        <Link
          href={SITE_CONFIG.routes.login}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#68738A] hover:text-[#171C31]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Login
        </Link>
      </div>

      <main className="mx-auto my-10 w-full max-w-md rounded-3xl border border-[#E8ECF4] bg-white p-7 sm:p-9 shadow-[0_18px_45px_rgba(23,28,49,0.06)]">
        <h1 className="text-2xl font-extrabold text-[#171C31]">Reset Password</h1>
        <p className="mt-1.5 text-sm text-[#68738A]">
          Enter your registered email address and we will send a secure reset link.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#EF4444]">
            {error}
          </div>
        )}

        {sent ? (
          <div className="mt-6 space-y-4 rounded-2xl border border-[#D1FAE5] bg-[#ECFDF5] p-4 text-xs text-[#065F46]">
            <div className="flex items-center gap-2 font-bold text-sm">
              <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
              Reset Link Sent
            </div>
            <p>
              Check your inbox at <strong>{email}</strong>. If the link expires, you
              can request another below.
            </p>
            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={handleSubmit}
              className="rounded-xl bg-[#171C31] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Reset Email"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="fp-email" className="mb-1.5 block text-xs font-semibold text-[#171C31]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A94A6]" />
                <input
                  id="fp-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@business.in"
                  className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm focus:border-[#3978F6] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#171C31] px-5 text-sm font-semibold text-white hover:bg-[#252C49] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>{loading ? "Sending..." : "Send Reset Link"}</span>
            </button>
          </form>
        )}
      </main>

      <p className="text-center text-xs text-[#68738A]">
        &copy; <CopyrightYear /> {SITE_CONFIG.name}
      </p>
    </div>
  );
}
