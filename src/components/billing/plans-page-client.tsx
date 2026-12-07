"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Check,
  Crown,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import type { SubscriptionState } from "@/lib/billing-service";
import {
  CustomBadge,
  CustomButton,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/custom-modal";

interface UsageSnapshot {
  productsCount: number;
  invoicesThisMonth: number;
  customersCount: number;
  staffCount: number;
}

const PLAN_COMPARISON = [
  {
    id: "none",
    name: "Free",
    monthly: 0,
    tagline: "Basic single-user billing starter",
    limits: { products: 50, invoices: 100, staff: 1, branches: 1 },
    features: [
      "Basic Sales & Purchase Billing",
      "Standard A4 Invoice PDF",
      "Up to 50 Products",
      "Up to 100 Monthly Invoices",
      "1 Staff User",
      "Local SQLite / Cloud Sync",
    ],
  },
  {
    id: "starter_499",
    name: "Starter",
    monthly: 499,
    tagline: "For growing retail & wholesale shops",
    limits: { products: 1000, invoices: 2500, staff: 5, branches: 2 },
    features: [
      "Full GST Billing + HSN & GSTR-1/3B Support",
      "12 Customizable Invoice Templates + QR Verify",
      "Up to 1,000 Products & Unit Conversions",
      "Up to 2,500 Monthly Invoices",
      "5 Staff Users with RBAC Permissions",
      "Payment Follow-ups & WhatsApp Reminders",
    ],
  },
  {
    id: "pro_999",
    name: "Pro",
    monthly: 999,
    tagline: "Complete multi-branch ERP & CA accounting",
    limits: { products: 50000, invoices: 100000, staff: 25, branches: 10 },
    popular: true,
    features: [
      "Everything in Starter + Unlimited Scale",
      "Double-Entry CA Accounting, Day Book & Balance Sheet",
      "Universal 50+ Reports & Custom Report Builder (.xlsx)",
      "Quotation Management & One-Click Invoice Conversion",
      "Multi-Shop Branches & Warehouse Stock Transfers",
      "Priority Cloud Backup & Audit Trail",
    ],
  },
];

const FEATURE_MATRIX = [
  { label: "Products Limit", free: "50", starter: "1,000", pro: "Unlimited (50,000+)" },
  { label: "Monthly Invoices", free: "100", starter: "2,500", pro: "Unlimited" },
  { label: "Staff Users & RBAC", free: "1 User", starter: "5 Users", pro: "25 Users" },
  { label: "Branches / Warehouses", free: "1", starter: "2", pro: "10" },
  { label: "12 Invoice Templates & QR", free: "Basic", starter: "All 12 + QR", pro: "All 12 + QR" },
  { label: "Quotations & Estimates", free: "Included", starter: "Included", pro: "Included + Bulk" },
  { label: "Payment Follow-ups & WhatsApp", free: "Basic", starter: "Full Scheduler", pro: "Full Scheduler" },
  { label: "Double-Entry Accounting & Day Book", free: "—", starter: "Included", pro: "Full CA Reports" },
  { label: "Custom Report Builder (.xlsx)", free: "—", starter: "Standard", pro: "Full Custom Builder" },
];

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PlansPageClient({
  businessName,
  userName,
  userEmail,
  subscription,
  usage,
}: {
  businessName: string;
  userName: string;
  userEmail: string;
  subscription: SubscriptionState;
  usage: UsageSnapshot;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const currentPlanMeta =
    PLAN_COMPARISON.find((p) => p.id === subscription.plan) ||
    (subscription.status === "trialing" ? PLAN_COMPARISON[2] : PLAN_COMPARISON[0]);

  const totalCycleDays = subscription.status === "trialing" ? 7 : 30;
  const activePlanRemainingDays = subscription.planExpiresAt
    ? Math.max(0, Math.ceil((new Date(subscription.planExpiresAt).getTime() - Date.now()) / 86400000))
    : 30;
  const remainingDays =
    subscription.status === "trialing"
      ? subscription.trialDaysRemaining
      : activePlanRemainingDays;
  const elapsedPct = Math.min(
    100,
    Math.max(5, Math.round(((totalCycleDays - remainingDays) / totalCycleDays) * 100))
  );

  const expiryDateStr =
    subscription.status === "trialing"
      ? subscription.trialEndsAt?.slice(0, 10) || "—"
      : subscription.planExpiresAt?.slice(0, 10) || "No Expiry (Free)";

  const startDateStr =
    subscription.trialStartedAt?.slice(0, 10) ||
    new Date().toISOString().slice(0, 10);

  const activateTrial = async () => {
    setBusyPlan("trial");
    try {
      const res = await fetch("/api/billing/activate-trial", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to activate free trial");
      showToast("7-Day Pro Free Trial activated!", "success");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Trial activation failed", "error");
    } finally {
      setBusyPlan(null);
    }
  };

  const handleUpgrade = async (planId: "starter_499" | "pro_999") => {
    setBusyPlan(planId);
    try {
      const res = await fetch("/api/billing/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId, billingCycle: cycle }),
      });
      const order = await res.json();
      if (!res.ok) {
        throw new Error(order.error || "Billing gateway is not configured yet.");
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error("Failed to load Razorpay Checkout SDK. Check your internet connection.");
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "Mera Vyapar",
        description: `${order.planName || planId} (${cycle}) — ${businessName}`,
        order_id: order.orderId,
        prefill: {
          name: userName,
          email: userEmail,
        },
        theme: { color: "#172033" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/billing/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              planId,
              billingCycle: cycle,
              ...response,
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            showToast(verifyData.error || "Payment verification failed.", "error");
            setBusyPlan(null);
            return;
          }
          showToast(`${order.planName || "Plan"} activated successfully!`, "success");
          setBusyPlan(null);
          router.refresh();
          window.location.reload();
        },
        modal: {
          ondismiss: () => {
            setBusyPlan(null);
          },
        },
      });
      rzp.open();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Unable to initiate payment", "error");
      setBusyPlan(null);
    }
  };

  const usageBars = [
    {
      label: "Active Products",
      used: usage.productsCount,
      limit: currentPlanMeta.limits.products,
    },
    {
      label: "Invoices This Month",
      used: usage.invoicesThisMonth,
      limit: currentPlanMeta.limits.invoices,
    },
    {
      label: "Customers",
      used: usage.customersCount,
      limit: currentPlanMeta.limits.products * 2,
    },
    {
      label: "Team / Staff Members",
      used: usage.staffCount,
      limit: currentPlanMeta.limits.staff,
    },
  ];

  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeading
          title="Subscription, Plan Details & Comparison"
          subtitle={`${businessName} • Manage active plan, expiry timeline, usage limits & upgrades`}
          actions={
            subscription.trialEligible && subscription.status !== "active" ? (
              <CustomButton onClick={() => void activateTrial()} disabled={busyPlan === "trial"}>
                <Sparkles className="h-4 w-4" />
                {busyPlan === "trial" ? "Activating..." : "Start 7-Day Pro Free Trial"}
              </CustomButton>
            ) : null
          }
        />

        {/* Top Row: Current Plan Expiry Graph + Usage Breakdown */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-2xl border border-[#EAECF0] bg-white p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-[#FFF7ED] text-[#F59E0B] flex items-center justify-center">
                  <Crown className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#667085]">Current Plan</div>
                  <h2 className="text-lg font-bold text-[#172033]">
                    {subscription.status === "trialing"
                      ? "Pro Free Trial (7 Days)"
                      : currentPlanMeta.name + " Plan"}
                  </h2>
                </div>
              </div>
              <CustomBadge
                tone={
                  subscription.status === "active"
                    ? "green"
                    : subscription.status === "trialing"
                    ? "blue"
                    : subscription.status === "expired"
                    ? "red"
                    : "neutral"
                }
              >
                {subscription.status.toUpperCase()}
              </CustomBadge>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F7F8FA] p-3 text-xs">
              <div>
                <div className="text-[#667085] flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Started
                </div>
                <div className="mt-0.5 font-bold text-[#172033]">{startDateStr}</div>
              </div>
              <div>
                <div className="text-[#667085]">Expiry Date</div>
                <div className="mt-0.5 font-bold text-[#172033]">{expiryDateStr}</div>
              </div>
              <div>
                <div className="text-[#667085]">Remaining</div>
                <div className="mt-0.5 font-bold text-indigo-600">{remainingDays} Day(s)</div>
              </div>
            </div>

            {/* Expiry Timeline Graph */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-[#172033]">Plan Cycle Timeline</span>
                <span className="text-[#667085]">{elapsedPct}% elapsed</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-[#EAECF0]">
                <div
                  className={`h-full rounded-full transition-all ${
                    remainingDays <= 2 && subscription.status !== "pending"
                      ? "bg-rose-500"
                      : "bg-indigo-600"
                  }`}
                  style={{ width: `${elapsedPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-[#EAECF0] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-indigo-600" /> Live Plan Usage &amp; Quota Graph
              </h3>
              <span className="text-xs text-[#667085]">Real-time workspace counts</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {usageBars.map((bar) => {
                const pct = Math.min(100, Math.round((bar.used / Math.max(1, bar.limit)) * 100));
                return (
                  <div key={bar.label} className="rounded-xl border border-[#EAECF0] p-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-[#172033]">{bar.label}</span>
                      <span className="font-mono text-[#667085]">
                        {bar.used.toLocaleString("en-IN")} / {bar.limit.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAECF0]">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Billing Cycle Toggle */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h3 className="text-base font-bold text-[#172033]">Available Plans</h3>
          <div className="inline-flex rounded-xl border border-[#EAECF0] bg-white p-1 text-xs">
            <button
              type="button"
              onClick={() => setCycle("monthly")}
              className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                cycle === "monthly" ? "bg-[#172033] text-white" : "text-[#667085]"
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setCycle("annual")}
              className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                cycle === "annual" ? "bg-[#172033] text-white" : "text-[#667085]"
              }`}
            >
              Annual (Save 15%)
            </button>
          </div>
        </div>

        {/* 3 Plan Cards */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {PLAN_COMPARISON.map((plan) => {
            const isCurrent =
              subscription.plan === plan.id ||
              (plan.id === "pro_999" && subscription.status === "trialing");
            const displayPrice =
              plan.monthly === 0
                ? 0
                : cycle === "annual"
                ? Math.round(plan.monthly * 12 * 0.85)
                : plan.monthly;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between space-y-5 ${
                  plan.popular
                    ? "border-indigo-600 bg-indigo-50/30 ring-2 ring-indigo-600/15"
                    : "border-[#EAECF0] bg-white"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold text-[#172033]">{plan.name}</h4>
                    {plan.popular ? (
                      <CustomBadge tone="blue">Most Popular</CustomBadge>
                    ) : isCurrent ? (
                      <CustomBadge tone="green">Current</CustomBadge>
                    ) : null}
                  </div>
                  <p className="text-xs text-[#667085]">{plan.tagline}</p>
                  <div className="text-2xl font-extrabold text-[#172033]">
                    ₹{displayPrice.toLocaleString("en-IN")}
                    <span className="text-xs font-normal text-[#667085]">
                      {plan.monthly === 0 ? " / forever" : cycle === "annual" ? " / year" : " / month"}
                    </span>
                  </div>
                  <ul className="space-y-2 pt-2 text-xs text-[#475467]">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.id === "none" ? (
                  <CustomButton variant="secondary" disabled>
                    {isCurrent ? "Active Base Plan" : "Included"}
                  </CustomButton>
                ) : (
                  <CustomButton
                    onClick={() => void handleUpgrade(plan.id as "starter_499" | "pro_999")}
                    disabled={busyPlan === plan.id}
                  >
                    <Zap className="h-4 w-4" />
                    {busyPlan === plan.id
                      ? "Preparing..."
                      : isCurrent
                      ? "Renew / Extend Plan"
                      : `Upgrade to ${plan.name}`}
                  </CustomButton>
                )}
              </div>
            );
          })}
        </div>

        {/* Full Feature Comparison Table */}
        <div className="rounded-2xl border border-[#EAECF0] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EAECF0] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-[#172033]">Complete Plan Feature Comparison</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F7F8FA] text-[#667085] border-b border-[#EAECF0]">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Feature</th>
                  <th className="px-5 py-3 text-center font-semibold">Free</th>
                  <th className="px-5 py-3 text-center font-semibold">Starter (₹499/mo)</th>
                  <th className="px-5 py-3 text-center font-semibold">Pro (₹999/mo)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {FEATURE_MATRIX.map((row) => (
                  <tr key={row.label}>
                    <td className="px-5 py-3 font-medium text-[#172033]">{row.label}</td>
                    <td className="px-5 py-3 text-center text-[#667085]">{row.free}</td>
                    <td className="px-5 py-3 text-center text-[#172033] font-medium">{row.starter}</td>
                    <td className="px-5 py-3 text-center text-indigo-700 font-bold">{row.pro}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
