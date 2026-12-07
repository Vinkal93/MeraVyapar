"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bell,
  Building2,
  CreditCard,
  Database,
  FileText,
  Landmark,
  Package,
  Palette,
  Receipt,
  Shield,
  Sliders,
  Users,
} from "lucide-react";
import {
  CustomBadge,
  CustomButton,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { BusinessNaturePanel } from "./business-nature-panel";
import { useToast } from "@/components/ui/custom-modal";
import { InvoiceCustomizationPanel } from "./invoice-customization-panel";
import {
  BackupPanel,
  SecurityPanel,
  StaffPanel,
  SubscriptionPanel,
} from "./settings-panels";

type SettingsSection =
  | "profile"
  | "invoice"
  | "gst"
  | "sales_purchase"
  | "inventory"
  | "payment_banking"
  | "notifications"
  | "staff"
  | "security"
  | "backup"
  | "appearance"
  | "subscription";

const CATEGORIES: Array<{
  key: SettingsSection;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: "profile", label: "Business Profile", icon: <Building2 className="h-4 w-4" /> },
  { key: "invoice", label: "Invoice & Documents", icon: <FileText className="h-4 w-4" /> },
  { key: "gst", label: "Tax & GST", icon: <Receipt className="h-4 w-4" /> },
  { key: "sales_purchase", label: "Sales & Purchase", icon: <Sliders className="h-4 w-4" /> },
  { key: "inventory", label: "Inventory", icon: <Package className="h-4 w-4" /> },
  { key: "payment_banking", label: "Payment & Banking", icon: <Landmark className="h-4 w-4" /> },
  { key: "notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
  { key: "staff", label: "Users, Staff & Roles", icon: <Users className="h-4 w-4" /> },
  { key: "security", label: "Security & Sessions", icon: <Shield className="h-4 w-4" /> },
  { key: "backup", label: "Backup & Data", icon: <Database className="h-4 w-4" /> },
  { key: "appearance", label: "Appearance", icon: <Palette className="h-4 w-4" /> },
  { key: "subscription", label: "Subscription & Plan", icon: <CreditCard className="h-4 w-4" /> },
];

export function SettingsClient({
  initialProfile,
  initialPreferences,
  initialUserPreferences,
  initialGstConfig,
  initialStaff,
  initialSessions,
  initialBackups,
  notificationsStatus,
  subscription,
  canManage,
  canManageStaff,
  canBackup,
}: {
  initialProfile: Record<string, unknown>;
  initialPreferences: Record<string, unknown>;
  initialUserPreferences: Record<string, unknown>;
  initialGstConfig: Record<string, unknown>;
  initialStaff: Array<Record<string, unknown>>;
  initialSessions: Array<Record<string, unknown>>;
  initialBackups: Array<Record<string, unknown>>;
  notificationsStatus: Record<string, { configured: boolean; status: string; label: string }>;
  subscription: {
    plan: string;
    status: string;
    startedAt: unknown;
    limits: { products: number | string; invoices: number | string; staff: number };
    usage: { products: number; invoices: number; staff: number };
    billingIntegrationConfigured: boolean;
  };
  canManage: boolean;
  canManageStaff: boolean;
  canBackup: boolean;
}) {
  const { showToast } = useToast();
  const [section, setSection] = useState<SettingsSection>("profile");
  const [profile, setProfile] = useState(initialProfile);
  const [prefs, setPrefs] = useState(initialPreferences);
  const [userPrefs, setUserPrefs] = useState(initialUserPreferences);
  const [saving, setSaving] = useState(false);

  async function saveScope(
    scope: "profile" | "preferences" | "user_preferences",
    data: Record<string, unknown>
  ) {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, data }),
      });
      const out = await res.json();
      if (!res.ok) {
        showToast(out.error || "Failed to save settings", "error");
        return;
      }
      if (out.profile) setProfile(out.profile);
      if (out.preferences) setPrefs(out.preferences);
      if (out.userPreferences) setUserPrefs(out.userPreferences);
      showToast("Settings saved.", "success");
    } finally {
      setSaving(false);
    }
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      showToast("Only PNG, JPG, or WEBP images are allowed.", "error");
      return;
    }
    if (file.size > 1_000_000) {
      showToast("Logo must be under 1 MB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProfile({ ...profile, logo_url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSignatureUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      showToast("Only PNG, JPG, or WEBP images are allowed.", "error");
      return;
    }
    if (file.size > 1_000_000) {
      showToast("Signature image must be under 1 MB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProfile({ ...profile, signature_url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeading
          title="Settings"
          subtitle="Configure business profile, invoicing, GST, inventory, banking, staff, security, and preferences."
        />

        {/* Mobile Category Selector */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setSection(c.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-semibold ${
                section === c.key
                  ? "bg-[#172033] text-white"
                  : "border border-[#EAECF0] bg-white text-[#667085]"
              }`}
            >
              {c.icon}
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
          {/* Desktop Left Navigation */}
          <aside className="hidden space-y-1 rounded-2xl border border-[#EAECF0] bg-white p-2.5 lg:block lg:self-start">
            {CATEGORIES.map((c) => {
              const active = section === c.key;
              function handleSignatureUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      showToast("Signature image must be under 200 KB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProfile({ ...profile, signature_url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setSection(c.key)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-[#172033] text-white"
                      : "text-[#475467] hover:bg-[#F7F8FA] hover:text-[#172033]"
                  }`}
                >
                  {c.icon}
                  <span>{c.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Content Area */}
          <div className="space-y-5">
            {section === "profile" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Business Profile Settings
                    </h3>
                    <p className="text-[12px] text-[#667085]">
                      Updates appear on invoices, reports, and business documents.
                    </p>
                  </div>
                  {canManage ? (
                    <CustomButton
                      disabled={saving}
                      onClick={() => void saveScope("profile", profile)}
                    >
                      {saving ? "Saving..." : "Save Profile"}
                    </CustomButton>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-[#EAECF0] bg-[#F7F8FA]">
                      {profile.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={String(profile.logo_url)}
                          alt="Business logo"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Building2 className="h-6 w-6 text-[#98A2B3]" />
                      )}
                    </div>
                    <div>
                      <label className="inline-block cursor-pointer rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 py-1.5 text-[12px] font-semibold text-[#344054] hover:bg-[#EAECF0]">
                        Upload Logo (PNG/JPG, max 1MB)
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-32 items-center justify-center overflow-hidden rounded-2xl border border-[#EAECF0] bg-white px-2">
                      {profile.signature_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={String(profile.signature_url)}
                          alt="Authorized Signature"
                          className="max-h-14 max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-[#98A2B3]">No signature</span>
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-block cursor-pointer rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 py-1.5 text-[12px] font-semibold text-[#344054] hover:bg-[#EAECF0]">
                        Upload Signature (PNG/JPG)
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleSignatureUpload}
                          className="hidden"
                        />
                      </label>
                      {Boolean(profile.signature_url) && (
                        <button
                          type="button"
                          onClick={() => setProfile({ ...profile, signature_url: null })}
                          className="text-left text-[11px] font-medium text-[#EF4444] hover:underline cursor-pointer"
                        >
                          Remove signature
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Business Name</label>
                    <input
                      type="text"
                      value={String(profile.name || "")}
                      onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Owner Name</label>
                    <input
                      type="text"
                      value={String(profile.owner_name || "")}
                      onChange={(e) => setProfile({ ...profile, owner_name: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Business Type</label>
                    <CustomDropdown
                      options={[
                        { value: "retail", label: "Retail Store" },
                        { value: "wholesale", label: "Wholesale / Distribution" },
                        { value: "services", label: "Services / Agency" },
                        { value: "manufacturing", label: "Manufacturing" },
                      ]}
                      value={String(profile.business_type || "retail")}
                      onChange={(v) => setProfile({ ...profile, business_type: v })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Email</label>
                    <input
                      type="email"
                      value={String(profile.email || "")}
                      onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Mobile Number</label>
                    <input
                      type="text"
                      value={String(profile.phone || "")}
                      onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Website</label>
                    <input
                      type="text"
                      value={String(profile.website || "")}
                      onChange={(e) => setProfile({ ...profile, website: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[12px] font-medium">Address</label>
                    <input
                      type="text"
                      value={String(profile.address || "")}
                      onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">City</label>
                    <input
                      type="text"
                      value={String(profile.city || "")}
                      onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">State</label>
                    <input
                      type="text"
                      value={String(profile.state || "")}
                      onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">PIN Code</label>
                    <input
                      type="text"
                      value={String(profile.pincode || "")}
                      onChange={(e) => setProfile({ ...profile, pincode: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Financial Year</label>
                    <input
                      type="text"
                      value={String(profile.financial_year || "2026-27")}
                      onChange={(e) => setProfile({ ...profile, financial_year: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                </div>

                <BusinessNaturePanel canManage={canManage} />
              </div>
            ) : null}

            {section === "invoice" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Invoice & Document Settings
                    </h3>
                    <p className="text-[12px] text-[#667085]">
                      Applies to future invoices only; issued invoice snapshots remain immutable.
                    </p>
                  </div>
                  {canManage ? (
                    <CustomButton
                      disabled={saving}
                      onClick={() => void saveScope("preferences", prefs)}
                    >
                      Save Invoice Settings
                    </CustomButton>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Invoice Prefix</label>
                    <input
                      type="text"
                      value={String(prefs.invoice_prefix || "INV")}
                      onChange={(e) => setPrefs({ ...prefs, invoice_prefix: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Next Invoice Seq</label>
                    <input
                      type="number"
                      value={Number(prefs.next_invoice_seq || 1001)}
                      onChange={(e) =>
                        setPrefs({ ...prefs, next_invoice_seq: Number(e.target.value) })
                      }
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Default Due Days</label>
                    <input
                      type="number"
                      value={Number(prefs.default_due_days || 15)}
                      onChange={(e) =>
                        setPrefs({ ...prefs, default_due_days: Number(e.target.value) })
                      }
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Default Invoice Notes</label>
                    <textarea
                      rows={2}
                      value={String(prefs.default_invoice_notes || "")}
                      onChange={(e) =>
                        setPrefs({ ...prefs, default_invoice_notes: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-2.5 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Terms & Conditions</label>
                    <textarea
                      rows={2}
                      value={String(prefs.default_terms || "")}
                      onChange={(e) => setPrefs({ ...prefs, default_terms: e.target.value })}
                      className="w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-2.5 text-[13px]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 border-t border-[#EAECF0] pt-4 text-[13px]">
                  {[
                    ["show_logo", "Show Business Logo"],
                    ["show_hsn", "Show HSN / SAC"],
                    ["show_tax_breakdown", "Show CGST / SGST / IGST Breakdown"],
                    ["show_bank_details", "Show Bank Details"],
                    ["show_upi_qr", "Show UPI QR"],
                    ["show_signature", "Show Signature Block"],
                  ].map(([k, label]) => (
                    <label key={k} className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(prefs[k])}
                        onChange={(e) =>
                          setPrefs({ ...prefs, [k]: e.target.checked ? 1 : 0 })
                        }
                        className="h-4 w-4 accent-[#172033]"
                      />
                      {label}
                    </label>
                  ))}
                </div>

                <InvoiceCustomizationPanel
                  businessName={String(initialProfile.name || "Mera Vyapar Business")}
                  prefs={prefs}
                  onChange={(patch) => setPrefs({ ...prefs, ...patch })}
                />
              </div>
            ) : null}

            {section === "gst" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Tax & GST Configuration
                    </h3>
                    <p className="text-[12px] text-[#667085]">
                      Integrated with the centralized GST & Tax Compliance engine.
                    </p>
                  </div>
                  <Link
                    href="/gst-tax"
                    className="rounded-xl bg-[#172033] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
                  >
                    Open Full GST Workspace →
                  </Link>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-[13px]">
                  <div className="rounded-xl bg-[#F7F8FA] p-3.5">
                    <p className="text-[11px] text-[#667085]">Registration Type</p>
                    <p className="mt-0.5 font-semibold capitalize text-[#172033]">
                      {String(initialGstConfig.registration_type || "regular")}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F7F8FA] p-3.5">
                    <p className="text-[11px] text-[#667085]">GSTIN</p>
                    <p className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {String(initialGstConfig.gstin || "Not configured")}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F7F8FA] p-3.5">
                    <p className="text-[11px] text-[#667085]">Verification Status</p>
                    <p className="mt-0.5 font-semibold capitalize text-[#172033]">
                      {String(initialGstConfig.verification_status || "unverified")}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-4">
                  <div>
                    <p className="text-[13px] font-semibold text-[#172033]">
                      Enable GST on Sales & Billing
                    </p>
                    <p className="text-[12px] text-[#667085]">
                      Turn off to create non-GST bills (0% GST calculated on Sales).
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canManage || saving}
                    onClick={() => {
                      const next = Number(prefs.gst_enabled ?? 1) ? 0 : 1;
                      setPrefs((prev) => ({ ...prev, gst_enabled: next }));
                      void saveScope("preferences", { ...prefs, gst_enabled: next });
                    }}
                    className={`inline-flex h-9 items-center rounded-xl px-4 text-[12px] font-semibold transition cursor-pointer ${
                      Number(prefs.gst_enabled ?? 1)
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-100"
                    }`}
                  >
                    {Number(prefs.gst_enabled ?? 1) ? "GST Enabled (ON)" : "GST Disabled (OFF)"}
                  </button>
                </div>
              </div>
            ) : null}

            {section === "sales_purchase" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
                  <h3 className="text-[15px] font-semibold text-[#172033]">
                    Sales & Purchase Preferences
                  </h3>
                  {canManage ? (
                    <CustomButton
                      disabled={saving}
                      onClick={() => void saveScope("preferences", prefs)}
                    >
                      Save Preferences
                    </CustomButton>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Default Price Type</label>
                    <CustomDropdown
                      options={[
                        { value: "exclusive", label: "Tax Exclusive" },
                        { value: "inclusive", label: "Tax Inclusive" },
                      ]}
                      value={String(prefs.default_price_type || "exclusive")}
                      onChange={(v) => setPrefs({ ...prefs, default_price_type: v })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Default Payment Terms</label>
                    <input
                      type="text"
                      value={String(prefs.default_payment_terms || "Due on Receipt")}
                      onChange={(e) =>
                        setPrefs({ ...prefs, default_payment_terms: e.target.value })
                      }
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-5 pt-2 text-[13px]">
                  {[
                    ["allow_negative_stock", "Allow Negative Stock"],
                    ["require_customer_for_sales", "Require Customer on Sales Bills"],
                    ["require_supplier_for_purchases", "Require Supplier on Purchase Bills"],
                    ["auto_stock_update", "Automatic Stock Ledger Update"],
                    ["round_off_enabled", "Enable Invoice Round-Off"],
                  ].map(([k, label]) => (
                    <label key={k} className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(prefs[k])}
                        onChange={(e) =>
                          setPrefs({ ...prefs, [k]: e.target.checked ? 1 : 0 })
                        }
                        className="h-4 w-4 accent-[#172033]"
                      />
                      {label}
                    </label>
                  ))}
                </div>

              </div>
            ) : null}

            {section === "inventory" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Inventory Settings
                    </h3>
                    <p className="text-[12px] text-[#667085]">
                      Stock valuation method is locked once inventory movements exist.
                    </p>
                  </div>
                  {canManage ? (
                    <CustomButton
                      disabled={saving}
                      onClick={() => void saveScope("preferences", prefs)}
                    >
                      Save Inventory Settings
                    </CustomButton>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Valuation Method</label>
                    <CustomDropdown
                      options={[
                        { value: "weighted_average", label: "Weighted Average" },
                        { value: "fifo", label: "FIFO" },
                      ]}
                      value={String(prefs.stock_valuation_method || "weighted_average")}
                      onChange={(v) => setPrefs({ ...prefs, stock_valuation_method: v })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">
                      Default Low Stock Threshold
                    </label>
                    <input
                      type="number"
                      value={Number(prefs.default_low_stock_threshold ?? 10)}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          default_low_stock_threshold: Number(e.target.value),
                        })
                      }
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Default Unit</label>
                    <input
                      type="text"
                      value={String(prefs.default_unit || "pcs")}
                      onChange={(e) => setPrefs({ ...prefs, default_unit: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                </div>

                <BusinessNaturePanel canManage={canManage} />
              </div>
            ) : null}

            {section === "payment_banking" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Payment & Banking Settings
                    </h3>
                    <p className="text-[12px] text-[#667085]">
                      Account numbers are masked in standard views for security.
                    </p>
                  </div>
                  {canManage ? (
                    <CustomButton
                      disabled={saving}
                      onClick={() => void saveScope("preferences", prefs)}
                    >
                      Save Banking Settings
                    </CustomButton>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Business UPI ID</label>
                    <input
                      type="text"
                      value={String(prefs.upi_id || "")}
                      onChange={(e) => setPrefs({ ...prefs, upi_id: e.target.value })}
                      placeholder="merchant@upi"
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Bank Name</label>
                    <input
                      type="text"
                      value={String(prefs.bank_name || "")}
                      onChange={(e) => setPrefs({ ...prefs, bank_name: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Account Holder</label>
                    <input
                      type="text"
                      value={String(prefs.account_holder || "")}
                      onChange={(e) => setPrefs({ ...prefs, account_holder: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Account Number</label>
                    <input
                      type="text"
                      value={String(prefs.account_number || "")}
                      onChange={(e) => setPrefs({ ...prefs, account_number: e.target.value })}
                      placeholder="Enter digits to update"
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 font-mono text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">IFSC Code</label>
                    <input
                      type="text"
                      value={String(prefs.ifsc || "")}
                      onChange={(e) => setPrefs({ ...prefs, ifsc: e.target.value.toUpperCase() })}
                      placeholder="SBIN0001234"
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 font-mono text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Branch Name</label>
                    <input
                      type="text"
                      value={String(prefs.branch_name || "")}
                      onChange={(e) => setPrefs({ ...prefs, branch_name: e.target.value })}
                      className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                    />
                  </div>
                </div>

                <BusinessNaturePanel canManage={canManage} />
              </div>
            ) : null}

            {section === "notifications" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
                  <h3 className="text-[15px] font-semibold text-[#172033]">
                    Notification Channels & Alerts
                  </h3>
                  {canManage ? (
                    <CustomButton
                      disabled={saving}
                      onClick={() => void saveScope("preferences", prefs)}
                    >
                      Save Notifications
                    </CustomButton>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {Object.entries(notificationsStatus).map(([k, st]) => (
                    <div key={k} className="rounded-xl bg-[#F7F8FA] p-3.5 text-[12px]">
                      <p className="font-semibold text-[#172033]">{st.label}</p>
                      <div className="mt-1">
                        <CustomBadge tone={st.configured ? "green" : "orange"}>
                          {st.configured ? "Connected" : "Not Configured"}
                        </CustomBadge>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-5 pt-2 text-[13px]">
                  {[
                    ["notify_invoice", "Invoice Created"],
                    ["notify_payment_received", "Payment Received"],
                    ["notify_payment_due", "Payment Due Reminders"],
                    ["notify_low_stock", "Low Stock Alerts"],
                    ["notify_purchase", "Purchase Recorded"],
                    ["channel_in_app", "In-App Notifications"],
                  ].map(([k, label]) => (
                    <label key={k} className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(prefs[k])}
                        onChange={(e) =>
                          setPrefs({ ...prefs, [k]: e.target.checked ? 1 : 0 })
                        }
                        className="h-4 w-4 accent-[#172033]"
                      />
                      {label}
                    </label>
                  ))}
                </div>

              </div>
            ) : null}

            {section === "staff" ? (
              <StaffPanel initialStaff={initialStaff} canManageStaff={canManageStaff} />
            ) : null}

            {section === "security" ? (
              <SecurityPanel initialSessions={initialSessions} />
            ) : null}

            {section === "backup" ? (
              <BackupPanel initialBackups={initialBackups} canBackup={canBackup} />
            ) : null}

            {section === "appearance" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Appearance & User Preferences
                    </h3>
                    <p className="text-[12px] text-[#667085]">
                      Stored per user across sessions.
                    </p>
                  </div>
                  <CustomButton
                    disabled={saving}
                    onClick={() => void saveScope("user_preferences", userPrefs)}
                  >
                    Save Preferences
                  </CustomButton>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Date Format</label>
                    <CustomDropdown
                      options={[
                        { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
                        { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
                      ]}
                      value={String(userPrefs.date_format || "DD/MM/YYYY")}
                      onChange={(v) => setUserPrefs({ ...userPrefs, date_format: v })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Table Density</label>
                    <CustomDropdown
                      options={[
                        { value: "comfortable", label: "Comfortable" },
                        { value: "compact", label: "Compact" },
                      ]}
                      value={String(userPrefs.table_density || "comfortable")}
                      onChange={(v) => setUserPrefs({ ...userPrefs, table_density: v })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium">Default Landing Page</label>
                    <CustomDropdown
                      options={[
                        { value: "/dashboard", label: "Dashboard" },
                        { value: "/sales", label: "Sales & Billing" },
                        { value: "/inventory", label: "Inventory" },
                      ]}
                      value={String(userPrefs.default_dashboard || "/dashboard")}
                      onChange={(v) => setUserPrefs({ ...userPrefs, default_dashboard: v })}
                    />
                  </div>
                </div>

                <BusinessNaturePanel canManage={canManage} />
              </div>
            ) : null}

            {section === "subscription" ? (
              <SubscriptionPanel subscription={subscription} />
            ) : null}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
