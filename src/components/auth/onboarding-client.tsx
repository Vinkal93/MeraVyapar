"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Layers, Sparkles } from "lucide-react";
import {
  BUSINESS_NATURE_OPTIONS,
  type BusinessNatureCode,
} from "@/config/industry-templates";
import { BrandLogo } from "@/components/brand-logo";
import { CustomBadge, CustomButton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/custom-modal";

interface PreviewPayload {
  templates: Array<{ code: string; label: string; version: string }>;
  groups: Array<{ name: string; parent?: string; exists: boolean }>;
  categories: Array<{ name: string; classificationType: string; exists: boolean }>;
  units: Array<{ name: string; shortName: string; measurementType: string; exists: boolean }>;
  conversions: Array<{ fromUnit: string; toUnit: string; factor: number; isConfigurable: boolean }>;
}

export function OnboardingClient({
  initialProfile,
  initialGstConfig,
}: {
  initialProfile: Record<string, unknown>;
  initialGstConfig: Record<string, unknown>;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  // Step 1: Business Nature
  const [name, setName] = useState(String(initialProfile.name || ""));
  const [phone, setPhone] = useState(String(initialProfile.phone || ""));
  const [primaryNature, setPrimaryNature] =
    useState<BusinessNatureCode>("general_retail");
  const [secondaryNatures, setSecondaryNatures] = useState<BusinessNatureCode[]>([]);

  // Step 2: Trade Mode & Location
  const [tradeMode, setTradeMode] = useState<"retail" | "wholesale" | "both">("retail");
  const [address, setAddress] = useState(String(initialProfile.address || ""));
  const [stateName, setStateName] = useState(String(initialProfile.state || ""));
  const [pincode, setPincode] = useState(String(initialProfile.pincode || ""));

  // Step 3: GST & Inventory Preferences
  const [regType, setRegType] = useState(
    String(initialGstConfig.registration_type || "unregistered")
  );
  const [gstin, setGstin] = useState(String(initialGstConfig.gstin || ""));
  const [invoicePrefix, setInvoicePrefix] = useState(
    String(initialProfile.invoice_prefix || "INV")
  );
  const [allowNegativeStock, setAllowNegativeStock] = useState(
    Boolean(initialProfile.allow_negative_stock)
  );

  // Step 4: Preview
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Step 5/6: Applied Result
  const [appliedSummary, setAppliedSummary] = useState<{
    groupsAdded: number;
    categoriesAdded: number;
    unitsAdded: number;
    conversionsAdded: number;
  } | null>(null);

  useEffect(() => {
    if (step !== 4) return;
    let active = true;
    setLoadingPreview(true);
    const codes = [primaryNature, ...secondaryNatures].join(",");
    fetch(`/api/inventory/templates?codes=${encodeURIComponent(codes)}`)
      .then((r) => r.json())
      .then((d) => {
        if (active && d.preview) setPreview(d.preview);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [step, primaryNature, secondaryNatures]);

  function toggleSecondary(code: BusinessNatureCode) {
    if (code === primaryNature) return;
    setSecondaryNatures((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  async function saveProfileAndGst() {
    const pRes = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "profile",
        data: {
          name,
          business_type: tradeMode === "both" ? "retail" : tradeMode,
          phone,
          address,
          state: stateName,
          pincode,
        },
      }),
    });
    if (!pRes.ok) {
      const d = await pRes.json();
      throw new Error(d.error || "Failed to save business details");
    }

    const gRes = await fetch("/api/gst/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        legal_name: name,
        trade_name: name,
        registration_type: regType,
        gstin: regType === "unregistered" ? null : gstin,
        state: stateName,
      }),
    });
    if (!gRes.ok) {
      const d = await gRes.json();
      throw new Error(d.error || "Failed to save GST settings");
    }

    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "preferences",
        data: {
          invoice_prefix: invoicePrefix,
          allow_negative_stock: allowNegativeStock,
        },
      }),
    });
  }

  async function handleConfirmAndApply(skipTemplate = false) {
    setSaving(true);
    try {
      await saveProfileAndGst();

      if (!skipTemplate) {
        const res = await fetch("/api/inventory/templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            primaryNature,
            secondaryNatures,
            tradeMode,
            conflictPolicy: "skip",
            markSetupCompleted: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to apply industry template");
        }
        setAppliedSummary(data.summary);
      }

      setStep(6);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Setup failed", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F9FF] px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-3xl items-center justify-between">
        <BrandLogo href="/dashboard" />
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="text-xs font-semibold text-[#68738A] hover:text-[#171C31] cursor-pointer"
        >
          Skip setup for now →
        </button>
      </div>

      <main className="mx-auto mt-8 max-w-3xl rounded-3xl border border-[#E8ECF4] bg-white p-7 sm:p-9 shadow-[0_18px_45px_rgba(23,28,49,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3978F6]">
              Step {step} of 6
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#171C31]">
              {step === 1 && "Select Your Business Nature"}
              {step === 2 && "Select Trade Mode & Location"}
              {step === 3 && "GST & Inventory Preferences"}
              {step === 4 && "Preview Proposed Industry Setup"}
              {step === 5 && "Confirm & Apply Setup"}
              {step === 6 && "Your Workspace Is Ready"}
            </h1>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <span
                key={n}
                className={`h-2 w-6 rounded-full ${
                  n <= step ? "bg-[#3978F6]" : "bg-[#EAECF0]"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="mt-6 space-y-5 text-sm">
          {step === 1 && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Business Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Business Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Primary Nature of Business
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {BUSINESS_NATURE_OPTIONS.map((opt) => {
                    const active = primaryNature === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => {
                          setPrimaryNature(opt.code);
                          setSecondaryNatures((prev) => prev.filter((c) => c !== opt.code));
                        }}
                        className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                          active
                            ? "border-[#3978F6] bg-[#EFF6FF]"
                            : "border-[#EAECF0] bg-[#FAFBFD] hover:border-[#D0D5DD]"
                        }`}
                      >
                        <p className="text-xs font-bold text-[#171C31]">{opt.label}</p>
                        <p className="mt-0.5 text-[11px] text-[#667085] line-clamp-2">
                          {opt.shortDescription}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Secondary Business Natures (Optional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {BUSINESS_NATURE_OPTIONS.filter((o) => o.code !== primaryNature).map((opt) => {
                    const selected = secondaryNatures.includes(opt.code);
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => toggleSecondary(opt.code)}
                        className={`rounded-full px-3 py-1 text-xs font-medium border cursor-pointer ${
                          selected
                            ? "bg-[#EFF6FF] border-[#3978F6] text-[#3978F6]"
                            : "bg-white border-[#EAECF0] text-[#475467]"
                        }`}
                      >
                        {selected ? "✓ " : "+ "}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label className="mb-2 block text-xs font-semibold">
                  How do you operate?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      ["retail", "Retail", "Walk-in & counter POS billing"],
                      ["wholesale", "Wholesale", "Bulk B2B & party credit"],
                      ["both", "Both", "Retail counter + Wholesale distribution"],
                    ] as const
                  ).map(([val, title, desc]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTradeMode(val)}
                      className={`rounded-xl border p-4 text-left cursor-pointer ${
                        tradeMode === val
                          ? "border-[#3978F6] bg-[#EFF6FF]"
                          : "border-[#EAECF0] bg-[#FAFBFD]"
                      }`}
                    >
                      <p className="font-bold text-[#171C31]">{title}</p>
                      <p className="mt-1 text-xs text-[#667085]">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold">State</label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Maharashtra / Delhi"
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">PIN Code</label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="400001"
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Shop / Office Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                />
              </div>
            </>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold">GST Registration</label>
                  <select
                    value={regType}
                    onChange={(e) => setRegType(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                  >
                    <option value="unregistered">Unregistered (Non-GST)</option>
                    <option value="regular">Regular GST</option>
                    <option value="composition">Composition Scheme</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Invoice Prefix</label>
                  <input
                    type="text"
                    value={invoicePrefix}
                    onChange={(e) => setInvoicePrefix(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                  />
                </div>
              </div>

              {regType !== "unregistered" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold">GSTIN (15-digit)</label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="27ABCDE1234F1Z5"
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3 font-mono uppercase"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                />
                Allow negative stock (sell even when stock is 0)
              </label>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4 text-xs">
              {loadingPreview || !preview ? (
                <p className="py-6 text-center text-[#667085]">
                  Generating template preview...
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {preview.templates.map((t) => (
                      <CustomBadge key={t.code} tone="blue">
                        {t.label} (v{t.version})
                      </CustomBadge>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[#EAECF0] p-3.5">
                      <p className="font-bold text-[#171C31]">
                        Stock Groups ({preview.groups.length})
                      </p>
                      <ul className="mt-2 space-y-1 max-h-40 overflow-y-auto text-[#475467]">
                        {preview.groups.map((g) => (
                          <li key={g.name}>
                            {g.parent ? `↳ ${g.name} (${g.parent})` : g.name}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-[#EAECF0] p-3.5">
                      <p className="font-bold text-[#171C31]">
                        Units ({preview.units.length}) &amp; Categories ({preview.categories.length})
                      </p>
                      <p className="mt-2 text-[#475467]">
                        Units: {preview.units.map((u) => u.shortName).join(", ")}
                      </p>
                      <p className="mt-2 text-[#475467]">
                        Categories: {preview.categories.map((c) => c.name).join(", ")}
                      </p>
                      {preview.conversions.length > 0 && (
                        <p className="mt-2 text-[#3478F6]">
                          Conversions:{" "}
                          {preview.conversions
                            .map((c) => `1 ${c.fromUnit} = ${c.factor} ${c.toUnit}`)
                            .join(" • ")}
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="rounded-2xl border border-[#EAECF0] bg-[#F7F9FF] p-5 space-y-2 text-xs">
              <p className="text-sm font-bold text-[#171C31] flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#3978F6]" />
                Ready to configure {name || "your business"}
              </p>
              <p className="text-[#475467]">
                Primary Nature: <strong>{primaryNature}</strong> • Trade Mode:{" "}
                <strong>{tradeMode}</strong>
              </p>
              <p className="text-[#475467]">
                Only missing Stock Groups, Categories, Units, and Conversions will be added. No dummy products, customers, or transactions will be created.
              </p>
            </div>
          )}

          {step === 6 && (
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-6 text-center space-y-3">
              <CheckCircle2 className="h-10 w-10 text-[#10B981] mx-auto" />
              <h2 className="text-lg font-bold text-[#065F46]">
                Business Setup Complete!
              </h2>
              {appliedSummary && (
                <p className="text-xs text-[#047857]">
                  Configured {appliedSummary.groupsAdded} Stock Groups,{" "}
                  {appliedSummary.categoriesAdded} Categories, {appliedSummary.unitsAdded} Units,
                  and {appliedSummary.conversionsAdded} Unit Conversions.
                </p>
              )}
              <div className="pt-2">
                <CustomButton
                  onClick={() => {
                    router.push("/dashboard");
                    router.refresh();
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    Go to Dashboard <ArrowRight className="h-4 w-4" />
                  </span>
                </CustomButton>
              </div>
            </div>
          )}
        </div>

        {step < 6 && (
          <div className="mt-8 flex items-center justify-between border-t border-[#EAECF0] pt-5">
            <CustomButton
              variant="secondary"
              disabled={step === 1 || saving}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              Back
            </CustomButton>
            <div className="flex items-center gap-2">
              {step === 5 ? (
                <>
                  <CustomButton
                    variant="secondary"
                    disabled={saving}
                    onClick={() => void handleConfirmAndApply(true)}
                  >
                    Skip Template
                  </CustomButton>
                  <CustomButton
                    disabled={saving}
                    onClick={() => void handleConfirmAndApply(false)}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4" />
                      {saving ? "Applying..." : "Confirm & Apply Setup"}
                    </span>
                  </CustomButton>
                </>
              ) : (
                <CustomButton onClick={() => setStep((s) => Math.min(5, s + 1))}>
                  <span className="inline-flex items-center gap-1.5">
                    Continue <ArrowRight className="h-4 w-4" />
                  </span>
                </CustomButton>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
