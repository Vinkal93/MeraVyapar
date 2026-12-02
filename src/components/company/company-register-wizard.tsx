"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Factory,
  MapPin,
  Settings2,
  ShieldCheck,
} from "lucide-react";

const STEPS = [
  { id: 1, label: "Business Info", icon: Building2 },
  { id: 2, label: "Legal & Address", icon: MapPin },
  { id: 3, label: "Admin Account", icon: ShieldCheck },
  { id: 4, label: "Configuration", icon: Settings2 },
  { id: 5, label: "Review & Launch", icon: CheckCircle2 },
];

export function CompanyRegisterWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    companyName: "",
    businessType: "manufacturer",
    ownerName: "",
    phone: "",
    email: "",
    website: "",
    gstRegType: "regular",
    gstin: "",
    address: "",
    city: "",
    state: "Maharashtra",
    pincode: "",
    country: "India",
    adminName: "",
    adminEmail: "",
    adminPhone: "",
    adminUserId: "",
    password: "",
    confirmPassword: "",
    primaryWarehouseName: "Main Factory Warehouse",
    currency: "INR",
    financialYear: "2026-27",
  });

  function updateField<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function validateStep(current: number): string | null {
    if (current === 1) {
      if (!form.companyName.trim()) return "Company / Factory name is required.";
      if (!form.ownerName.trim()) return "Owner / Promoter name is required.";
      if (!form.email.trim() || !form.email.includes("@")) return "Valid business email is required.";
    }
    if (current === 2) {
      if (form.pincode.trim() && !/^\d{6}$/.test(form.pincode.trim())) {
        return "PIN code must be 6 digits.";
      }
      if (form.gstin.trim() && form.gstin.trim().length !== 15) {
        return "GSTIN must be 15 characters if provided.";
      }
    }
    if (current === 3) {
      const adminEmail = (form.adminEmail || form.email).trim();
      if (!adminEmail || !adminEmail.includes("@")) return "Valid administrator email is required.";
      if (form.password.length < 6) return "Administrator password must be at least 6 characters.";
      if (form.password !== form.confirmPassword) return "Passwords do not match.";
    }
    return null;
  }

  function nextStep() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError("");
    setStep((s) => Math.min(5, s + 1));
  }

  function prevStep() {
    setError("");
    setStep((s) => Math.max(1, s - 1));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = validateStep(3);
    if (err) {
      setError(err);
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register_company",
          ...form,
          adminName: form.adminName.trim() || form.ownerName.trim(),
          adminEmail: (form.adminEmail || form.email).trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Company registration failed.");
        return;
      }
      router.push(data.redirectTo || "/company");
      router.refresh();
    } catch {
      setError("Network error during registration. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white";
  const labelCls =
    "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400";

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Login Portal
          </Link>
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <Factory className="h-3.5 w-3.5 text-indigo-600" />
            Factory & Multi-Shop Setup
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Register Your Company
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Set up your central warehouse, branches, and Merchant Admin workspace.
            </p>
          </div>

          {/* Stepper */}
          <div className="mb-8 grid grid-cols-5 gap-2">
            {STEPS.map((item) => {
              const Icon = item.icon;
              const active = step === item.id;
              const done = step > item.id;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition ${
                    active
                      ? "border-indigo-600 bg-indigo-50/70 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/40 dark:text-indigo-300"
                      : done
                      ? "border-emerald-200 bg-emerald-50/60 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                      : "border-slate-200 bg-slate-50/50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/40"
                  }`}
                >
                  <Icon className="mb-1 h-4 w-4" />
                  <span className="text-[11px] font-semibold leading-tight">{item.label}</span>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelCls}>Company / Factory Name *</label>
                  <input
                    className={inputCls}
                    value={form.companyName}
                    onChange={(e) => updateField("companyName", e.target.value)}
                    placeholder="e.g. Bharat Precision Manufacturing Pvt Ltd"
                  />
                </div>
                <div>
                  <label className={labelCls}>Business Type</label>
                  <select
                    className={inputCls}
                    value={form.businessType}
                    onChange={(e) => updateField("businessType", e.target.value)}
                  >
                    <option value="manufacturer">Manufacturer / Factory</option>
                    <option value="distributor">Wholesale Distributor</option>
                    <option value="multi_shop_retail">Multi-Shop Retail Chain</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Owner / Director Name *</label>
                  <input
                    className={inputCls}
                    value={form.ownerName}
                    onChange={(e) => updateField("ownerName", e.target.value)}
                    placeholder="e.g. Rajesh Sharma"
                  />
                </div>
                <div>
                  <label className={labelCls}>Business Email *</label>
                  <input
                    type="email"
                    className={inputCls}
                    value={form.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    placeholder="contact@company.in"
                  />
                </div>
                <div>
                  <label className={labelCls}>Phone Number</label>
                  <input
                    className={inputCls}
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Website (Optional)</label>
                  <input
                    className={inputCls}
                    value={form.website}
                    onChange={(e) => updateField("website", e.target.value)}
                    placeholder="https://company.in"
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>GST Registration Type</label>
                  <select
                    className={inputCls}
                    value={form.gstRegType}
                    onChange={(e) => updateField("gstRegType", e.target.value)}
                  >
                    <option value="regular">Regular GST</option>
                    <option value="composition">Composition Scheme</option>
                    <option value="unregistered">Unregistered</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>GSTIN (15 Characters)</label>
                  <input
                    className={inputCls}
                    value={form.gstin}
                    onChange={(e) => updateField("gstin", e.target.value.toUpperCase())}
                    placeholder="27AABCU9603R1ZM"
                    maxLength={15}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Head Office / Factory Address</label>
                  <input
                    className={inputCls}
                    value={form.address}
                    onChange={(e) => updateField("address", e.target.value)}
                    placeholder="Plot 42, MIDC Industrial Area"
                  />
                </div>
                <div>
                  <label className={labelCls}>City</label>
                  <input
                    className={inputCls}
                    value={form.city}
                    onChange={(e) => updateField("city", e.target.value)}
                    placeholder="Pune"
                  />
                </div>
                <div>
                  <label className={labelCls}>State</label>
                  <input
                    className={inputCls}
                    value={form.state}
                    onChange={(e) => updateField("state", e.target.value)}
                    placeholder="Maharashtra"
                  />
                </div>
                <div>
                  <label className={labelCls}>PIN Code</label>
                  <input
                    className={inputCls}
                    value={form.pincode}
                    onChange={(e) => updateField("pincode", e.target.value)}
                    placeholder="411001"
                    maxLength={6}
                  />
                </div>
                <div>
                  <label className={labelCls}>Country</label>
                  <input
                    className={inputCls}
                    value={form.country}
                    onChange={(e) => updateField("country", e.target.value)}
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Administrator Name</label>
                  <input
                    className={inputCls}
                    value={form.adminName}
                    onChange={(e) => updateField("adminName", e.target.value)}
                    placeholder={form.ownerName || "Administrator Full Name"}
                  />
                </div>
                <div>
                  <label className={labelCls}>Administrator Email *</label>
                  <input
                    type="email"
                    className={inputCls}
                    value={form.adminEmail || form.email}
                    onChange={(e) => updateField("adminEmail", e.target.value)}
                    placeholder="admin@company.in"
                  />
                </div>
                <div>
                  <label className={labelCls}>Admin Phone</label>
                  <input
                    className={inputCls}
                    value={form.adminPhone}
                    onChange={(e) => updateField("adminPhone", e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <label className={labelCls}>Preferred Admin User ID (Optional)</label>
                  <input
                    className={inputCls}
                    value={form.adminUserId}
                    onChange={(e) => updateField("adminUserId", e.target.value)}
                    placeholder="ADM-01"
                  />
                </div>
                <div>
                  <label className={labelCls}>Password (min 6 chars) *</label>
                  <input
                    type="password"
                    className={inputCls}
                    value={form.password}
                    onChange={(e) => updateField("password", e.target.value)}
                    placeholder="Create a strong password"
                  />
                </div>
                <div>
                  <label className={labelCls}>Confirm Password *</label>
                  <input
                    type="password"
                    className={inputCls}
                    value={form.confirmPassword}
                    onChange={(e) => updateField("confirmPassword", e.target.value)}
                    placeholder="Re-enter password"
                  />
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelCls}>Primary Factory Warehouse Name</label>
                  <input
                    className={inputCls}
                    value={form.primaryWarehouseName}
                    onChange={(e) => updateField("primaryWarehouseName", e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>Base Currency</label>
                  <select
                    className={inputCls}
                    value={form.currency}
                    onChange={(e) => updateField("currency", e.target.value)}
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Financial Year</label>
                  <select
                    className={inputCls}
                    value={form.financialYear}
                    onChange={(e) => updateField("financialYear", e.target.value)}
                  >
                    <option value="2026-27">FY 2026-27</option>
                    <option value="2025-26">FY 2025-26</option>
                  </select>
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-800/40">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className="text-xs text-slate-500">Company Name</span>
                    <p className="font-semibold text-slate-900 dark:text-white">{form.companyName}</p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Business Type</span>
                    <p className="font-semibold capitalize text-slate-900 dark:text-white">
                      {form.businessType.replace(/_/g, " ")}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Owner / Admin</span>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {form.adminName || form.ownerName} ({form.adminEmail || form.email})
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">GSTIN & Location</span>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {form.gstin || "Unregistered"} • {form.city || form.state}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Primary Warehouse</span>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {form.primaryWarehouseName}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Financial Year & Currency</span>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {form.financialYear} ({form.currency})
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-5 dark:border-slate-800">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={prevStep}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Previous
                </button>
              ) : (
                <div />
              )}

              {step < 5 ? (
                <button
                  type="button"
                  onClick={nextStep}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? "Creating Company..." : "Register Company & Open Admin"}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
