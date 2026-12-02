"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getRedirectResult } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase-client";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Factory,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Store,
  UserCheck,
} from "lucide-react";
import { LoginForm } from "./auth-forms";

type AuthPortalMode = "portal" | "shop" | "company_shop" | "company_admin";

export function PortalAuthSelector() {
  const [mode, setMode] = useState<AuthPortalMode>("portal");
  const [completingGoogleRedirect, setCompletingGoogleRedirect] = useState(false);
  const [redirectError, setRedirectError] = useState("");

  useEffect(() => {
    let active = true;
    async function completePendingGoogleRedirect() {
      const hasPendingFlag =
        typeof window !== "undefined" &&
        sessionStorage.getItem("mv_google_redirect") === "1";
      if (hasPendingFlag && active) {
        setCompletingGoogleRedirect(true);
      }
      try {
        const cred = await getRedirectResult(firebaseAuth);
        let user = cred?.user ?? null;
        if (!user && hasPendingFlag) {
          await firebaseAuth.authStateReady();
          user = firebaseAuth.currentUser;
        }
        if (!user) {
          if (hasPendingFlag) sessionStorage.removeItem("mv_google_redirect");
          if (active) setCompletingGoogleRedirect(false);
          return;
        }
        if (active) setCompletingGoogleRedirect(true);
        const idToken = await user.getIdToken();
        const res = await fetch("/api/auth/firebase", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken, rememberMe: true }),
        });
        const data = (await res.json()) as { error?: string; redirectTo?: string };
        sessionStorage.removeItem("mv_google_redirect");
        if (!res.ok) {
          if (active) {
            setRedirectError(data.error || `Workspace login failed (HTTP ${res.status}).`);
            setMode("shop");
            setCompletingGoogleRedirect(false);
          }
          return;
        }
        window.location.assign(data.redirectTo || "/dashboard");
      } catch (err) {
        sessionStorage.removeItem("mv_google_redirect");
        if (active) {
          setRedirectError(
            err instanceof Error ? err.message : "Google sign-in could not be completed."
          );
          setMode("shop");
          setCompletingGoogleRedirect(false);
        }
      }
    }
    completePendingGoogleRedirect();
    return () => {
      active = false;
    };
  }, []);

  // Company Shop Login state
  const [shopCompanyCode, setShopCompanyCode] = useState("");
  const [shopEmployeeId, setShopEmployeeId] = useState("");
  const [shopPassword, setShopPassword] = useState("");
  const [shopRemember, setShopRemember] = useState(true);
  const [shopError, setShopError] = useState("");
  const [shopLoading, setShopLoading] = useState(false);

  // Company Admin Login state
  const [adminCompanyCode, setAdminCompanyCode] = useState("");
  const [adminIdentifier, setAdminIdentifier] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminRemember, setAdminRemember] = useState(true);
  const [adminError, setAdminError] = useState("");
  const [adminLoading, setAdminLoading] = useState(false);

  async function handleCompanyShopSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShopError("");
    setShopLoading(true);
    try {
      const res = await fetch("/api/auth/company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "company_shop_login",
          companyCode: shopCompanyCode,
          shopOrEmployeeId: shopEmployeeId,
          password: shopPassword,
          rememberMe: shopRemember,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setShopError(data.error || "Failed to sign in to branch shop.");
        return;
      }
      window.location.assign(data.redirectTo || "/dashboard");
    } catch {
      setShopError("Network error while signing in. Please try again.");
    } finally {
      setShopLoading(false);
    }
  }

  async function handleCompanyAdminSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAdminError("");
    setAdminLoading(true);
    try {
      const res = await fetch("/api/auth/company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "company_admin_login",
          companyCode: adminCompanyCode,
          adminIdOrEmail: adminIdentifier,
          password: adminPassword,
          rememberMe: adminRemember,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminError(data.error || "Failed to sign in to company admin.");
        return;
      }
      window.location.assign(data.redirectTo || "/company");
    } catch {
      setAdminError("Network error while signing in. Please try again.");
    } finally {
      setAdminLoading(false);
    }
  }

  if (completingGoogleRedirect) {
    return (
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Completing Google Sign-In...
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Verifying your account and opening your Mera Vyapar dashboard.
        </p>
      </div>
    );
  }

  if (mode === "shop") {
    return (
      <div className="w-full space-y-4">
        {redirectError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {redirectError}
          </div>
        )}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMode("portal")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Portal Selection
          </button>
          <button
            type="button"
            onClick={() => setMode("company_shop")}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
          >
            Login with Company Account
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <LoginForm />
      </div>
    );
  }

  if (mode === "company_shop") {
    return (
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <button
          type="button"
          onClick={() => setMode("shop")}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Shop Login
        </button>

        <div className="mb-6">
          <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <Store className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Company Branch Shop Login
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Sign in using the branch credentials issued by your Company Admin.
          </p>
        </div>

        {shopError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            {shopError}
          </div>
        )}

        <form onSubmit={handleCompanyShopSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Company Code / Business ID
            </label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                value={shopCompanyCode}
                onChange={(e) => setShopCompanyCode(e.target.value.toUpperCase())}
                placeholder="e.g. CMP-1001"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Shop ID / Employee ID
            </label>
            <div className="relative">
              <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                value={shopEmployeeId}
                onChange={(e) => setShopEmployeeId(e.target.value.toUpperCase())}
                placeholder="e.g. SHP-01 or EMP-101"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Branch Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                value={shopPassword}
                onChange={(e) => setShopPassword(e.target.value)}
                placeholder="Enter branch password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={shopRemember}
              onChange={(e) => setShopRemember(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
            />
            Keep me signed in on this terminal
          </label>

          <button
            type="submit"
            disabled={shopLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <KeyRound className="h-4 w-4" />
            {shopLoading ? "Signing in..." : "Sign In to Branch Shop"}
          </button>
        </form>
      </div>
    );
  }

  if (mode === "company_admin") {
    return (
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <button
          type="button"
          onClick={() => setMode("portal")}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Portal Selection
        </button>

        <div className="mb-6">
          <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-indigo-600">
            <Factory className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Factory / Company Admin Login
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage warehouses, branch shops, stock transfers & consolidated reports.
          </p>
        </div>

        {adminError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            {adminError}
          </div>
        )}

        <form onSubmit={handleCompanyAdminSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Company ID / Business ID
            </label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                value={adminCompanyCode}
                onChange={(e) => setAdminCompanyCode(e.target.value.toUpperCase())}
                placeholder="e.g. CMP-1001"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Administrator Email / User ID
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                value={adminIdentifier}
                onChange={(e) => setAdminIdentifier(e.target.value)}
                placeholder="admin@company.in"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={adminRemember}
              onChange={(e) => setAdminRemember(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
            />
            Keep me signed in
          </label>

          <button
            type="submit"
            disabled={adminLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <ShieldCheck className="h-4 w-4" />
            {adminLoading ? "Signing in..." : "Sign In to Company Admin"}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          New factory or multi-branch company?{" "}
          <Link
            href="/company/register"
            className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
          >
            Register Your Company →
          </Link>
        </div>
      </div>
    );
  }

  // Default: mode === "portal"
  return (
    <div className="w-full space-y-5">
      <div className="text-center sm:text-left">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Welcome to Mera Vyapar
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Choose how you want to sign in to your business workspace.
        </p>
      </div>

      <div className="grid gap-3.5">
        <button
          type="button"
          onClick={() => setMode("shop")}
          className="group flex w-full items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-600 group-hover:text-white dark:bg-indigo-950/60 dark:text-indigo-400">
            <Store className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Shop Login
              </h2>
              <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              For independent retail shops (Google / Email) and company branch stores.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMode("company_admin")}
          className="group flex w-full items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-slate-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800 transition group-hover:bg-slate-900 group-hover:text-white dark:bg-slate-800 dark:text-slate-200">
            <Factory className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Factory / Company Login
              </h2>
              <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-900 dark:group-hover:text-white" />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Central Merchant Admin for factories, warehouses, multiple shops & stock transfers.
            </p>
          </div>
        </button>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
        <span>Setting up a new multi-branch factory?</span>
        <Link
          href="/company/register"
          className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
        >
          Register Company →
        </Link>
      </div>
    </div>
  );
}
