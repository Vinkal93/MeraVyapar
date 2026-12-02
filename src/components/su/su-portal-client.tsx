"use client";

import React, { useState } from "react";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Save,
  ShieldCheck,
  TestTube2,
} from "lucide-react";
import { CustomModal } from "@/components/ui/custom-modal";
import { CustomBadge, CustomButton } from "@/components/ui/primitives";

interface SuConfigState {
  adminEmail: string;
  razorpay: {
    keyId: string;
    keySecretMasked: string;
    webhookSecretMasked: string;
    hasKeySecret: boolean;
    hasWebhookSecret: boolean;
    isConfigured: boolean;
  };
  businesses: Array<Record<string, unknown>>;
  payments: Array<Record<string, unknown>>;
}

export function SuPortalClient({
  initialSessionEmail,
  initialData,
}: {
  initialSessionEmail: string | null;
  initialData: SuConfigState | null;
}) {
  const [sessionEmail, setSessionEmail] = useState<string | null>(initialSessionEmail);
  const [data, setData] = useState<SuConfigState | null>(initialData);

  // Step 1 Login
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Step 2 Secret PIN Modal
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);

  // Razorpay Form
  const [keyId, setKeyId] = useState(initialData?.razorpay.keyId || "");
  const [keySecret, setKeySecret] = useState(
    initialData?.razorpay.keySecretMasked || ""
  );
  const [webhookSecret, setWebhookSecret] = useState(
    initialData?.razorpay.webhookSecretMasked || ""
  );
  const [rzpMsg, setRzpMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [rzpBusy, setRzpBusy] = useState(false);

  async function loadConfig() {
    const res = await fetch("/api/su/config");
    if (!res.ok) return;
    const json = (await res.json()) as SuConfigState;
    setData(json);
    setSessionEmail(json.adminEmail);
    setKeyId(json.razorpay.keyId || "");
    setKeySecret(json.razorpay.keySecretMasked || "");
    setWebhookSecret(json.razorpay.webhookSecretMasked || "");
  }

  async function handleStep1(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/su/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "step1", email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || "Invalid credentials.");
        return;
      }
      setChallengeToken(json.challengeToken);
      setPin("");
      setPinError("");
    } catch {
      setAuthError("Network error. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleVerifyPin(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeToken) return;
    setPinError("");
    setPinBusy(true);
    try {
      const res = await fetch("/api/su/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_pin", challengeToken, pin }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPinError(json.error || "Invalid Secret PIN.");
        return;
      }
      setChallengeToken(null);
      await loadConfig();
    } catch {
      setPinError("Network error verifying PIN.");
    } finally {
      setPinBusy(false);
    }
  }

  async function handleSaveRazorpay(e: React.FormEvent) {
    e.preventDefault();
    setRzpBusy(true);
    setRzpMsg(null);
    try {
      const res = await fetch("/api/su/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_razorpay",
          keyId,
          keySecret,
          webhookSecret,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setRzpMsg({ type: "err", text: json.error || "Failed to save Razorpay keys." });
        return;
      }
      setKeyId(json.razorpay.keyId || "");
      setKeySecret(json.razorpay.keySecretMasked || "");
      setWebhookSecret(json.razorpay.webhookSecretMasked || "");
      setRzpMsg({ type: "ok", text: "Razorpay keys & webhook secret saved securely." });
    } finally {
      setRzpBusy(false);
    }
  }

  async function handleTestRazorpay() {
    setRzpBusy(true);
    setRzpMsg(null);
    try {
      const res = await fetch("/api/su/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_razorpay" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setRzpMsg({ type: "err", text: json.error || "Razorpay connection test failed." });
        return;
      }
      setRzpMsg({
        type: "ok",
        text: `${json.test.message} (Mode: ${String(json.test.mode).toUpperCase()})`,
      });
    } finally {
      setRzpBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/su/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setSessionEmail(null);
    setData(null);
    setEmail("");
    setPassword("");
  }

  if (!sessionEmail || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] px-4 py-12 dark:bg-[#0b1120]">
        <div className="w-full max-w-md rounded-2xl border border-[#EAECF0] bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#172033] text-white dark:bg-indigo-600">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-[#172033] dark:text-white">
              Mera Vyapar — Super Admin (/su)
            </h1>
            <p className="mt-1 text-xs text-[#667085] dark:text-slate-400">
              Platform administration, Razorpay gateway configuration & billing logs
            </p>
          </div>

          {authError && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
              {authError}
            </div>
          )}

          <form onSubmit={handleStep1} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#667085]">
                Super Admin Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="superadmin@meravyapar.in"
                  className="h-10 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-10 pr-3 text-sm text-[#172033] outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#667085]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="h-10 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-10 pr-3 text-sm text-[#172033] outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <CustomButton type="submit" className="w-full" disabled={authBusy}>
              {authBusy ? "Verifying..." : "Continue to Secret PIN →"}
            </CustomButton>
          </form>
        </div>

        {/* STEP 2: SECRET PIN MODAL POPUP */}
        <CustomModal
          open={Boolean(challengeToken)}
          onClose={() => setChallengeToken(null)}
          title="Enter Super Admin Secret PIN"
          subtitle="Two-factor verification required to access /su"
        >
          <form onSubmit={handleVerifyPin} className="space-y-4">
            {pinError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {pinError}
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#667085]">
                Secret PIN
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
                <input
                  type="password"
                  required
                  autoFocus
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter Secret PIN"
                  className="h-10 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-10 pr-3 font-mono text-sm text-[#172033] outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <CustomButton
                type="button"
                variant="secondary"
                onClick={() => setChallengeToken(null)}
              >
                Cancel
              </CustomButton>
              <CustomButton type="submit" disabled={pinBusy}>
                {pinBusy ? "Unlocking..." : "Verify PIN & Enter /su"}
              </CustomButton>
            </div>
          </form>
        </CustomModal>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] px-4 py-6 dark:bg-[#0b1120] sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#EAECF0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#172033] text-white dark:bg-indigo-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#172033] dark:text-white">
                Mera Vyapar — Super Admin Console (/su)
              </h1>
              <p className="text-xs text-[#667085]">Signed in as {sessionEmail}</p>
            </div>
          </div>
          <CustomButton variant="secondary" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            Logout
          </CustomButton>
        </div>

        {/* Razorpay Configuration */}
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Razorpay Gateway & Webhook Configuration
                </h2>
                <p className="text-xs text-[#667085]">
                  Webhook endpoint:{" "}
                  <code className="rounded bg-[#F7F8FA] px-1.5 py-0.5 font-mono">
                    /api/billing/razorpay/webhook
                  </code>
                </p>
              </div>
            </div>
            <CustomBadge tone={data.razorpay.isConfigured ? "green" : "orange"}>
              {data.razorpay.isConfigured ? "Configured" : "Not Configured"}
            </CustomBadge>
          </div>

          {rzpMsg && (
            <div
              className={`mb-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
                rzpMsg.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {rzpMsg.text}
            </div>
          )}

          <form onSubmit={handleSaveRazorpay} className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#667085]">
                Razorpay Key ID *
              </label>
              <input
                required
                value={keyId}
                onChange={(e) => setKeyId(e.target.value)}
                placeholder="rzp_test_xxxxxxxxxxxxx"
                className="h-10 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 font-mono text-xs text-[#172033]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#667085]">
                Razorpay Key Secret
              </label>
              <input
                type="password"
                value={keySecret}
                onChange={(e) => setKeySecret(e.target.value)}
                placeholder="Enter Key Secret"
                className="h-10 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 font-mono text-xs text-[#172033]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#667085]">
                Webhook Secret
              </label>
              <input
                type="password"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder="Enter Webhook Secret"
                className="h-10 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 font-mono text-xs text-[#172033]"
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-3">
              <CustomButton type="submit" disabled={rzpBusy}>
                <Save className="h-4 w-4" />
                {rzpBusy ? "Saving..." : "Save Razorpay Keys"}
              </CustomButton>
              <CustomButton
                type="button"
                variant="secondary"
                disabled={rzpBusy}
                onClick={handleTestRazorpay}
              >
                <TestTube2 className="h-4 w-4" />
                Test Razorpay Connection
              </CustomButton>
            </div>
          </form>
        </div>

        {/* Registered Businesses & Subscriptions */}
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-[#172033] dark:text-white">
              Registered Businesses & Subscriptions ({data.businesses.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAECF0] font-semibold uppercase text-[#667085]">
                  <th className="py-2 pr-4">Business</th>
                  <th className="py-2 pr-4">Owner / Email</th>
                  <th className="py-2 pr-4">Plan</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Expiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {data.businesses.map((b) => (
                  <tr key={String(b.id)}>
                    <td className="py-2.5 pr-4 font-semibold text-[#172033]">
                      {String(b.name || "")}
                    </td>
                    <td className="py-2.5 pr-4 text-[#667085]">
                      {String(b.owner_name || "—")} • {String(b.email || "—")}
                    </td>
                    <td className="py-2.5 pr-4">
                      <CustomBadge tone="blue">
                        {String(b.subscription_plan || "none")}
                      </CustomBadge>
                    </td>
                    <td className="py-2.5 pr-4">
                      <CustomBadge
                        tone={
                          b.subscription_status === "active"
                            ? "green"
                            : b.subscription_status === "trialing"
                            ? "purple"
                            : "orange"
                        }
                      >
                        {String(b.subscription_status || "pending")}
                      </CustomBadge>
                    </td>
                    <td className="py-2.5 text-[#667085]">
                      {String(b.plan_expires_at || b.trial_ends_at || "—").slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Subscription Payments */}
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-bold text-[#172033] dark:text-white">
            Subscription Payment Logs ({data.payments.length})
          </h2>
          {data.payments.length === 0 ? (
            <p className="text-xs text-[#667085]">No subscription payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EAECF0] font-semibold uppercase text-[#667085]">
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Business</th>
                    <th className="py-2 pr-4">Plan</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">Razorpay Payment ID</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {data.payments.map((p) => (
                    <tr key={String(p.id)}>
                      <td className="py-2.5 pr-4 text-[#667085]">
                        {String(p.created_at || "").slice(0, 10)}
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-[#172033]">
                        {String(p.business_name || p.business_id)}
                      </td>
                      <td className="py-2.5 pr-4">{String(p.plan_id)}</td>
                      <td className="py-2.5 pr-4 font-bold">
                        ₹{(Number(p.amount_paise || 0) / 100).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[#667085]">
                        {String(p.razorpay_payment_id || "—")}
                      </td>
                      <td className="py-2.5">
                        <CustomBadge tone={p.status === "paid" ? "green" : "neutral"}>
                          {String(p.status)}
                        </CustomBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
