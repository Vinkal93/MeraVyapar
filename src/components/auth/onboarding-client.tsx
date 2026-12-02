"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { CustomButton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/custom-modal";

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

  const [name, setName] = useState(String(initialProfile.name || ""));
  const [businessType, setBusinessType] = useState(
    String(initialProfile.business_type || "retail")
  );
  const [phone, setPhone] = useState(String(initialProfile.phone || ""));
  const [address, setAddress] = useState(String(initialProfile.address || ""));
  const [stateName, setStateName] = useState(String(initialProfile.state || ""));
  const [pincode, setPincode] = useState(String(initialProfile.pincode || ""));
  const [fy, setFy] = useState(String(initialProfile.financial_year || "2026-27"));

  const [regType, setRegType] = useState(
    String(initialGstConfig.registration_type || "unregistered")
  );
  const [gstin, setGstin] = useState(String(initialGstConfig.gstin || ""));
  const [invoicePrefix, setInvoicePrefix] = useState(
    String(initialProfile.invoice_prefix || "INV")
  );

  async function saveAndContinue(finish = false) {
    setSaving(true);
    try {
      const pRes = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "profile",
          data: {
            name,
            business_type: businessType,
            phone,
            address,
            state: stateName,
            pincode,
            financial_year: fy,
          },
        }),
      });
      if (!pRes.ok) {
        const d = await pRes.json();
        showToast(d.error || "Failed to save business details", "error");
        return;
      }

      if (step >= 3 || finish) {
        const gRes = await fetch("/api/gst/config", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            legal_name: name,
            trade_name: name,
            registration_type: regType,
            gstin: regType === "unregistered" ? null : gstin,
            state: stateName,
            financial_year: fy,
          }),
        });
        if (!gRes.ok) {
          const d = await gRes.json();
          showToast(d.error || "Failed to save GST settings", "error");
          return;
        }
      }

      if (step >= 4 || finish) {
        await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope: "preferences",
            data: { invoice_prefix: invoicePrefix },
          }),
        });
      }

      if (finish) {
        showToast("Business setup complete!", "success");
        router.push("/dashboard");
        router.refresh();
      } else {
        setStep((s) => Math.min(4, s + 1));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F9FF] px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-2xl items-center justify-between">
        <BrandLogo href="/dashboard" />
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="text-xs font-semibold text-[#68738A] hover:text-[#171C31] cursor-pointer"
        >
          Skip for now →
        </button>
      </div>

      <main className="mx-auto mt-8 max-w-2xl rounded-3xl border border-[#E8ECF4] bg-white p-7 sm:p-9 shadow-[0_18px_45px_rgba(23,28,49,0.06)]">
        <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3978F6]">
              Step {step} of 4
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#171C31]">
              Set up your Mera Vyapar workspace
            </h1>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((n) => (
              <span
                key={n}
                className={`h-2 w-7 rounded-full ${
                  n <= step ? "bg-[#3978F6]" : "bg-[#EAECF0]"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="mt-6 space-y-4 text-sm">
          {step === 1 && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">Business Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Business Type</label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                  >
                    <option value="retail">Retail</option>
                    <option value="wholesale">Wholesale</option>
                    <option value="distributor">Distributor</option>
                    <option value="manufacturer">Manufacturer</option>
                    <option value="services">Service Business</option>
                    <option value="other">Other</option>
                  </select>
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
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">Business Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Shop/Office No, Street, Area"
                  className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">State</label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Maharashtra"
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
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">GST Registration Type</label>
                <select
                  value={regType}
                  onChange={(e) => setRegType(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                >
                  <option value="regular">Regular GST Registered</option>
                  <option value="composition">Composition Scheme</option>
                  <option value="unregistered">Unregistered</option>
                  <option value="sez">SEZ Unit</option>
                </select>
              </div>
              {regType !== "unregistered" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold">15-Digit GSTIN</label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="27AABCU9603R1ZM"
                    className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3 font-mono"
                  />
                </div>
              )}
            </>
          )}

          {step === 4 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Financial Year</label>
                <input
                  type="text"
                  value={fy}
                  onChange={(e) => setFy(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Invoice Prefix</label>
                <input
                  type="text"
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                  className="h-10 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] px-3"
                />
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-[#EAECF0] pt-5">
          {step > 1 ? (
            <CustomButton variant="secondary" onClick={() => setStep((s) => s - 1)}>
              Back
            </CustomButton>
          ) : (
            <span />
          )}
          <CustomButton
            disabled={saving}
            onClick={() => void saveAndContinue(step === 4)}
          >
            {step === 4 ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>{saving ? "Saving..." : "Finish & Open Dashboard"}</span>
              </>
            ) : (
              <>
                <span>{saving ? "Saving..." : "Save & Continue"}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </CustomButton>
        </div>
      </main>
    </div>
  );
}
