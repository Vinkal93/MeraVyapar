"use client";

import React, { useState } from "react";
import { Check, Crown, ShieldCheck, Sparkles } from "lucide-react";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";
import type { PaidPlanId, SubscriptionState } from "@/lib/billing-service";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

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

export function PlanSelectionModal({
  open,
  onClose,
  subscription,
  businessName,
  userEmail,
  userName,
  forceSelection = false,
}: {
  open: boolean;
  onClose: () => void;
  subscription: SubscriptionState;
  businessName: string;
  userEmail: string;
  userName: string;
  forceSelection?: boolean;
}) {
  const { showToast } = useToast();
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleStartTrial() {
    setBusyPlan("trial");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/billing/activate-trial", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to activate free trial.");
        return;
      }
      showToast("7-Day Free Trial activated! Welcome to Mera Vyapar.", "success");
      window.location.reload();
    } catch {
      setErrorMsg("Network error activating trial.");
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleRazorpayCheckout(planId: PaidPlanId) {
    setBusyPlan(planId);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/billing/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const order = await res.json();
      if (!res.ok) {
        setErrorMsg(order.error || "Unable to initiate Razorpay checkout.");
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setErrorMsg("Failed to load Razorpay Checkout SDK. Check your internet connection.");
        return;
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "Mera Vyapar",
        description: `${order.planName} — ${businessName}`,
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
              ...response,
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            setErrorMsg(verifyData.error || "Payment verification failed.");
            return;
          }
          showToast(`${order.planName} activated successfully!`, "success");
          window.location.reload();
        },
      });
      rzp.open();
    } catch {
      setErrorMsg("Network error starting Razorpay payment.");
    } finally {
      setBusyPlan(null);
    }
  }

  return (
    <CustomModal
      open={open}
      onClose={() => {
        if (!forceSelection) onClose();
      }}
      title={
        subscription.isExpired
          ? "Your Plan Has Expired — Choose a Plan to Continue"
          : "Choose Your Mera Vyapar Plan"
      }
      subtitle="Start with a 7-day free trial or subscribe monthly via Razorpay"
      maxWidthClass="max-w-4xl"
    >
      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {/* 7-Day Free Trial */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] p-5 dark:border-slate-700 dark:bg-slate-800/70">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Sparkles className="h-3 w-3" />
              1 Week Free
            </div>
            <h3 className="text-lg font-bold text-[#172033]">7-Day Free Trial</h3>
            <p className="mt-1 text-2xl font-extrabold text-[#172033]">
              ₹0 <span className="text-xs font-medium text-[#667085]">/ 7 days</span>
            </p>
            <p className="mt-2 text-xs text-[#667085]">
              Full access to Billing, Inventory, Accounts, Cash/Bank & GST for 7 days.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-[#344054]">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Full Sales, Purchase & Inventory
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Double-Entry Accounts & Banking
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                GST & Tax Reports included
              </li>
            </ul>
          </div>
          <div className="mt-5">
            <CustomButton
              variant="secondary"
              className="w-full"
              disabled={!subscription.trialEligible || busyPlan !== null}
              onClick={handleStartTrial}
            >
              {!subscription.trialEligible
                ? "Trial Already Used"
                : busyPlan === "trial"
                ? "Activating..."
                : "Start 7-Day Free Trial"}
            </CustomButton>
          </div>
        </div>

        {/* ₹499 Starter Plan (Without GST) */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#EAECF0] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
              <ShieldCheck className="h-3 w-3" />
              Without GST
            </div>
            <h3 className="text-lg font-bold text-[#172033]">Starter Plan</h3>
            <p className="mt-1 text-2xl font-extrabold text-[#172033]">
              ₹499 <span className="text-xs font-medium text-[#667085]">/ month</span>
            </p>
            <p className="mt-2 text-xs text-[#667085]">
              Best for non-GST retail shops, traders & local businesses.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-[#344054]">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-blue-600" />
                Unlimited Non-GST Billing & PDF
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-blue-600" />
                Inventory, Customers & Suppliers
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-blue-600" />
                Accounts, Cash/Bank & Transactions
              </li>
            </ul>
          </div>
          <div className="mt-5">
            <CustomButton
              variant="secondary"
              className="w-full"
              disabled={busyPlan !== null}
              onClick={() => handleRazorpayCheckout("starter_499")}
            >
              {busyPlan === "starter_499" ? "Opening Razorpay..." : "Pay ₹499 / month"}
            </CustomButton>
          </div>
        </div>

        {/* ₹999 Pro Plan (With GST & All Reports) */}
        <div className="flex flex-col justify-between rounded-2xl border-2 border-[#3478F6] bg-white p-5 shadow-sm dark:bg-slate-900">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Crown className="h-3 w-3" />
              Recommended • With GST
            </div>
            <h3 className="text-lg font-bold text-[#172033]">Pro Plan</h3>
            <p className="mt-1 text-2xl font-extrabold text-[#172033]">
              ₹999 <span className="text-xs font-medium text-[#667085]">/ month</span>
            </p>
            <p className="mt-2 text-xs text-[#667085]">
              Complete GST Billing, GSTR-1/3B, E-Invoice, PDF Reports & Multi-Shop.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-[#344054]">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-indigo-600" />
                Everything in Starter Plan
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-indigo-600" />
                GST Invoices, CGST/SGST/IGST & HSN
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-indigo-600" />
                GSTR-1/3B, ITC, PDF Exports & Company Admin
              </li>
            </ul>
          </div>
          <div className="mt-5">
            <CustomButton
              className="w-full"
              disabled={busyPlan !== null}
              onClick={() => handleRazorpayCheckout("pro_999")}
            >
              {busyPlan === "pro_999" ? "Opening Razorpay..." : "Pay ₹999 / month"}
            </CustomButton>
          </div>
        </div>
      </div>
    </CustomModal>
  );
}
