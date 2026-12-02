"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, ShieldCheck } from "lucide-react";
import {
  CustomBadge,
  CustomButton,
  CustomTable,
} from "@/components/ui/primitives";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import type { GstBusinessConfig } from "@/lib/gst-service";

const REG_TYPES = [
  { value: "regular", label: "Regular Taxpayer" },
  { value: "composition", label: "Composition Scheme" },
  { value: "unregistered", label: "Unregistered" },
  { value: "sez", label: "SEZ Unit / Developer" },
];

const FILING_FREQS = [
  { value: "monthly", label: "Monthly (GSTR-1 / 3B)" },
  { value: "quarterly", label: "Quarterly (QRMP / CMP-08)" },
];

const ROUNDING_RULES = [
  { value: "nearest", label: "Nearest Rupee" },
  { value: "floor", label: "Round Down (Floor)" },
  { value: "ceil", label: "Round Up (Ceil)" },
  { value: "none", label: "No Rounding" },
];

export function GstSettingsPanel({
  initialConfig,
  initialRules,
  initialHsn,
  missingHsnProducts,
  canManageSettings,
  canManageRules,
  onConfigSaved,
}: {
  initialConfig: GstBusinessConfig;
  initialRules: Array<Record<string, unknown>>;
  initialHsn: Array<Record<string, unknown>>;
  missingHsnProducts: Array<Record<string, unknown>>;
  canManageSettings: boolean;
  canManageRules: boolean;
  onConfigSaved: (cfg: GstBusinessConfig) => void;
}) {
  const { showToast } = useToast();
  const [cfg, setCfg] = useState<GstBusinessConfig>(initialConfig);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const [rules, setRules] = useState(initialRules);
  const [ruleModal, setRuleModal] = useState(false);
  const [newRule, setNewRule] = useState({
    taxCategory: "Standard GST",
    rate: "18",
    cessRate: "0",
    effectiveFrom: new Date().toISOString().slice(0, 10),
    supplyType: "all",
    hsnSacCode: "",
    notificationRef: "",
  });

  const [hsnList, setHsnList] = useState(initialHsn);
  const [hsnModal, setHsnModal] = useState(false);
  const [newHsn, setNewHsn] = useState({
    code: "",
    codeType: "HSN" as "HSN" | "SAC",
    description: "",
    gstRate: "18",
    unit: "pcs",
  });

  async function saveConfig() {
    setSaving(true);
    try {
      const res = await fetch("/api/gst/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfg),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to save GST settings", "error");
        return;
      }
      setCfg(data.config);
      onConfigSaved(data.config);
      showToast("GST settings saved.", "success");
    } finally {
      setSaving(false);
    }
  }

  async function verifyGstin() {
    setVerifying(true);
    setVerifyMsg(null);
    try {
      const res = await fetch("/api/gst/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gstin: cfg.gstin }),
      });
      const data = await res.json();
      setVerifyMsg(data.message || `Status: ${data.status}`);
      if (data.verified) {
        showToast("GSTIN verified with provider.", "success");
      } else {
        showToast(data.status === "provider_not_configured" ? "Local format validated; live GSP verification not configured." : data.message || "Verification failed", "info");
      }
    } finally {
      setVerifying(false);
    }
  }

  async function handleAddRule() {
    const res = await fetch("/api/gst/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newRule,
        rate: Number(newRule.rate),
        cessRate: Number(newRule.cessRate),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to add rule", "error");
      return;
    }
    setRules(data.rules);
    setRuleModal(false);
    showToast("Tax rule added and audited.", "success");
  }

  async function handleToggleRule(ruleId: string, nextActive: boolean) {
    const res = await fetch("/api/gst/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ruleId, isActive: nextActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to update rule", "error");
      return;
    }
    setRules(data.rules);
    showToast("Tax rule updated.", "success");
  }

  async function handleAddHsn() {
    const res = await fetch("/api/gst/hsn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newHsn,
        gstRate: Number(newHsn.gstRate),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to save HSN/SAC", "error");
      return;
    }
    setHsnList(data.items);
    setHsnModal(false);
    setNewHsn({ code: "", codeType: "HSN", description: "", gstRate: "18", unit: "pcs" });
    showToast("HSN/SAC saved.", "success");
  }

  return (
    <div className="space-y-6">
      {/* Business Registration & Configuration */}
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
          <div>
            <h3 className="text-[15px] font-semibold text-[#172033]">
              GST Business Registration & Preferences
            </h3>
            <p className="text-[12px] text-[#667085]">
              Configure registration type, GSTIN, place of supply, composition scheme, and e-compliance thresholds.
            </p>
          </div>
          {canManageSettings ? (
            <CustomButton onClick={() => void saveConfig()} disabled={saving}>
              {saving ? "Saving..." : "Save Configuration"}
            </CustomButton>
          ) : null}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#344054]">
              Registration Type
            </label>
            <CustomDropdown
              options={REG_TYPES}
              value={cfg.registration_type}
              onChange={(val) =>
                setCfg({
                  ...cfg,
                  registration_type: val,
                  composition_scheme: val === "composition" ? 1 : 0,
                })
              }
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#344054]">
              Legal Name
            </label>
            <input
              type="text"
              value={cfg.legal_name}
              onChange={(e) => setCfg({ ...cfg, legal_name: e.target.value })}
              className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px] text-[#172033]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#344054]">
              Trade Name
            </label>
            <input
              type="text"
              value={cfg.trade_name}
              onChange={(e) => setCfg({ ...cfg, trade_name: e.target.value })}
              className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px] text-[#172033]"
            />
          </div>

          {cfg.registration_type !== "unregistered" ? (
            <div className="md:col-span-2">
              <label className="mb-1 block text-[12px] font-medium text-[#344054]">
                GSTIN (15-character)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cfg.gstin || ""}
                  onChange={(e) => setCfg({ ...cfg, gstin: e.target.value.toUpperCase() })}
                  placeholder="e.g. 27AABCU9603R1ZM"
                  className="h-9 flex-1 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 font-mono text-[13px] text-[#172033]"
                />
                <CustomButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void verifyGstin()}
                  disabled={verifying || !cfg.gstin}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {verifying ? "Checking..." : "Verify GSTIN"}
                </CustomButton>
                <CustomBadge
                  tone={cfg.verification_status === "verified" ? "green" : "orange"}
                >
                  {cfg.verification_status}
                </CustomBadge>
              </div>
              {verifyMsg ? (
                <p className="mt-1.5 text-[11px] text-[#475467]">{verifyMsg}</p>
              ) : null}
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#344054]">
              State / State Code
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={cfg.state || ""}
                onChange={(e) => setCfg({ ...cfg, state: e.target.value })}
                placeholder="Maharashtra"
                className="h-9 flex-1 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px] text-[#172033]"
              />
              <input
                type="text"
                value={cfg.state_code || ""}
                onChange={(e) => setCfg({ ...cfg, state_code: e.target.value })}
                placeholder="27"
                className="h-9 w-16 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2 text-center font-mono text-[13px] text-[#172033]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#344054]">
              Filing Frequency
            </label>
            <CustomDropdown
              options={FILING_FREQS}
              value={cfg.filing_frequency}
              onChange={(val) => setCfg({ ...cfg, filing_frequency: val })}
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#344054]">
              Tax Rounding Rule
            </label>
            <CustomDropdown
              options={ROUNDING_RULES}
              value={cfg.rounding_rule}
              onChange={(val) => setCfg({ ...cfg, rounding_rule: val })}
            />
          </div>

          {cfg.registration_type === "composition" ? (
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#344054]">
                Composition Rate (%)
              </label>
              <input
                type="number"
                step="0.5"
                value={cfg.composition_rate}
                onChange={(e) =>
                  setCfg({ ...cfg, composition_rate: Number(e.target.value) })
                }
                className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px] text-[#172033]"
              />
            </div>
          ) : null}
        </div>

        {cfg.registration_type === "composition" ? (
          <div className="mt-4 rounded-xl border border-[#FEDF89] bg-[#FFFAEB] p-3 text-[12px] text-[#B54708]">
            <strong>Composition Scheme Active:</strong> Business issues Bill of Supply without charging GST separately on invoices and cannot claim Input Tax Credit (ITC).
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-5 border-t border-[#EAECF0] pt-4 text-[13px] text-[#344054]">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(cfg.gst_enabled)}
              onChange={(e) => setCfg({ ...cfg, gst_enabled: e.target.checked ? 1 : 0 })}
              className="h-4 w-4 accent-[#172033]"
            />
            GST Enabled
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(cfg.default_tax_inclusive)}
              onChange={(e) =>
                setCfg({ ...cfg, default_tax_inclusive: e.target.checked ? 1 : 0 })
              }
              className="h-4 w-4 accent-[#172033]"
            />
            Default Tax-Inclusive Pricing
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(cfg.hsn_required)}
              onChange={(e) => setCfg({ ...cfg, hsn_required: e.target.checked ? 1 : 0 })}
              className="h-4 w-4 accent-[#172033]"
            />
            Require HSN/SAC on Items
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(cfg.einvoice_enabled)}
              onChange={(e) =>
                setCfg({ ...cfg, einvoice_enabled: e.target.checked ? 1 : 0 })
              }
              className="h-4 w-4 accent-[#172033]"
            />
            E-Invoice Applicable
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(cfg.eway_bill_enabled)}
              onChange={(e) =>
                setCfg({ ...cfg, eway_bill_enabled: e.target.checked ? 1 : 0 })
              }
              className="h-4 w-4 accent-[#172033]"
            />
            E-Way Bill Applicable
          </label>
        </div>
      </div>

      {/* Configurable Tax Rules */}
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-[#172033]">
              Tax Rules & Effective Dates
            </h3>
            <p className="text-[12px] text-[#667085]">
              Historical invoices preserve their original tax snapshots when rules change.
            </p>
          </div>
          {canManageRules ? (
            <CustomButton size="sm" onClick={() => setRuleModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Tax Rule
            </CustomButton>
          ) : null}
        </div>

        <CustomTable
          headers={[
            "Category",
            "Rate",
            "Cess",
            "Effective From",
            "HSN/SAC",
            "Notification Ref",
            "Status",
            "Action",
          ]}
        >
          {rules.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-4 py-6 text-center text-[13px] text-[#98A2B3]">
                No custom tax rules configured yet.
              </td>
            </tr>
          ) : (
            rules.map((r) => (
              <tr key={String(r.id)}>
                <td className="px-4 py-3 font-medium text-[#172033]">
                  {String(r.tax_category)}
                </td>
                <td className="px-4 py-3">{Number(r.rate)}%</td>
                <td className="px-4 py-3">{Number(r.cess_rate ?? 0)}%</td>
                <td className="px-4 py-3 text-[12px] text-[#667085]">
                  {String(r.effective_from)}
                </td>
                <td className="px-4 py-3 font-mono text-[12px]">
                  {String(r.hsn_sac_code || "All")}
                </td>
                <td className="px-4 py-3 text-[12px] text-[#667085]">
                  {String(r.notification_ref || "—")}
                </td>
                <td className="px-4 py-3">
                  <CustomBadge tone={r.is_active ? "green" : "neutral"}>
                    {r.is_active ? "Active" : "Inactive"}
                  </CustomBadge>
                </td>
                <td className="px-4 py-3">
                  {canManageRules ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleRule(String(r.id), !Boolean(r.is_active))
                      }
                      className="text-[12px] font-medium text-[#3478F6] hover:underline"
                    >
                      {r.is_active ? "Disable" : "Enable"}
                    </button>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))
          )}
        </CustomTable>
      </div>

      {/* HSN / SAC Master */}
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[#172033]">
              HSN / SAC Master & Missing Code Warnings
            </h3>
            <p className="text-[12px] text-[#667085]">
              {missingHsnProducts.length > 0 ? (
                <span className="inline-flex items-center gap-1 text-[#B54708]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {missingHsnProducts.length} active products are missing HSN/SAC codes.
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#027A48]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  All active products have HSN/SAC codes assigned.
                </span>
              )}
            </p>
          </div>
          {canManageSettings ? (
            <CustomButton size="sm" onClick={() => setHsnModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add HSN / SAC
            </CustomButton>
          ) : null}
        </div>

        <CustomTable headers={["Code", "Type", "Description", "GST Rate", "Unit", "Status"]}>
          {hsnList.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-6 text-center text-[13px] text-[#98A2B3]">
                No HSN/SAC entries added yet.
              </td>
            </tr>
          ) : (
            hsnList.map((h) => (
              <tr key={String(h.id)}>
                <td className="px-4 py-3 font-mono font-semibold text-[#172033]">
                  {String(h.code)}
                </td>
                <td className="px-4 py-3">
                  <CustomBadge tone={h.code_type === "HSN" ? "blue" : "purple"}>
                    {String(h.code_type)}
                  </CustomBadge>
                </td>
                <td className="px-4 py-3 text-[13px] text-[#475467]">
                  {String(h.description)}
                </td>
                <td className="px-4 py-3">{Number(h.gst_rate)}%</td>
                <td className="px-4 py-3">{String(h.unit)}</td>
                <td className="px-4 py-3">
                  <CustomBadge tone="green">{String(h.status)}</CustomBadge>
                </td>
              </tr>
            ))
          )}
        </CustomTable>
      </div>

      {/* Add Rule Modal */}
      <CustomModal open={ruleModal} onClose={() => setRuleModal(false)} title="Add Tax Rule">
        <div className="space-y-3 text-[13px]">
          <div>
            <label className="mb-1 block text-[12px] font-medium">Tax Category</label>
            <input
              type="text"
              value={newRule.taxCategory}
              onChange={(e) => setNewRule({ ...newRule, taxCategory: e.target.value })}
              className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium">GST Rate (%)</label>
              <input
                type="number"
                step="0.05"
                value={newRule.rate}
                onChange={(e) => setNewRule({ ...newRule, rate: e.target.value })}
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium">Cess (%)</label>
              <input
                type="number"
                step="0.05"
                value={newRule.cessRate}
                onChange={(e) => setNewRule({ ...newRule, cessRate: e.target.value })}
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium">Effective From</label>
              <input
                type="date"
                value={newRule.effectiveFrom}
                onChange={(e) => setNewRule({ ...newRule, effectiveFrom: e.target.value })}
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium">HSN/SAC (Optional)</label>
              <input
                type="text"
                value={newRule.hsnSacCode}
                onChange={(e) => setNewRule({ ...newRule, hsnSacCode: e.target.value })}
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium">Notification Reference</label>
            <input
              type="text"
              value={newRule.notificationRef}
              onChange={(e) => setNewRule({ ...newRule, notificationRef: e.target.value })}
              placeholder="e.g. CBIC Notification No. 01/2017"
              className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <CustomButton variant="secondary" onClick={() => setRuleModal(false)}>
              Cancel
            </CustomButton>
            <CustomButton onClick={() => void handleAddRule()}>Save Rule</CustomButton>
          </div>
        </div>
      </CustomModal>

      {/* Add HSN/SAC Modal */}
      <CustomModal open={hsnModal} onClose={() => setHsnModal(false)} title="Add HSN / SAC Classification">
        <div className="space-y-3 text-[13px]">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium">Type</label>
              <CustomDropdown
                options={[
                  { value: "HSN", label: "HSN (Goods)" },
                  { value: "SAC", label: "SAC (Services)" },
                ]}
                value={newHsn.codeType}
                onChange={(val) => setNewHsn({ ...newHsn, codeType: val as "HSN" | "SAC" })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium">Code</label>
              <input
                type="text"
                value={newHsn.code}
                onChange={(e) => setNewHsn({ ...newHsn, code: e.target.value })}
                placeholder={newHsn.codeType === "HSN" ? "e.g. 8517" : "e.g. 998314"}
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium">Description</label>
            <input
              type="text"
              value={newHsn.description}
              onChange={(e) => setNewHsn({ ...newHsn, description: e.target.value })}
              className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium">GST Rate (%)</label>
              <input
                type="number"
                step="0.05"
                value={newHsn.gstRate}
                onChange={(e) => setNewHsn({ ...newHsn, gstRate: e.target.value })}
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium">Unit</label>
              <input
                type="text"
                value={newHsn.unit}
                onChange={(e) => setNewHsn({ ...newHsn, unit: e.target.value })}
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <CustomButton variant="secondary" onClick={() => setHsnModal(false)}>
              Cancel
            </CustomButton>
            <CustomButton onClick={() => void handleAddHsn()}>Save Code</CustomButton>
          </div>
        </div>
      </CustomModal>
    </div>
  );
}
