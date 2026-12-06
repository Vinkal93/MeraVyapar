"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Layers, RefreshCw, Sparkles } from "lucide-react";
import {
  BUSINESS_NATURE_OPTIONS,
  type BusinessNatureCode,
} from "@/config/industry-templates";
import { useToast } from "@/components/ui/custom-modal";
import { CustomBadge, CustomButton } from "@/components/ui/primitives";

interface SetupStatus {
  primaryNature: BusinessNatureCode | null;
  secondaryNatures: BusinessNatureCode[];
  tradeMode: "retail" | "wholesale" | "both";
  setupCompleted: boolean;
  appliedTemplates: Array<{
    code: BusinessNatureCode;
    version: string;
    appliedAt: string;
    isPrimary: boolean;
  }>;
  counts: {
    groups: number;
    categories: number;
    units: number;
    conversions: number;
    products: number;
  };
}

interface PreviewData {
  templates: Array<{ code: string; label: string; version: string }>;
  groups: Array<{ name: string; parent?: string; exists: boolean }>;
  categories: Array<{ name: string; classificationType: string; exists: boolean }>;
  units: Array<{ name: string; shortName: string; measurementType: string; exists: boolean }>;
  conversions: Array<{ fromUnit: string; toUnit: string; factor: number; isConfigurable: boolean }>;
  conflicts: {
    groups: string[];
    categories: string[];
    units: string[];
  };
}

export function BusinessNaturePanel({ canManage }: { canManage: boolean }) {
  const { showToast } = useToast();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [primary, setPrimary] = useState<BusinessNatureCode>("general_retail");
  const [secondary, setSecondary] = useState<BusinessNatureCode[]>([]);
  const [tradeMode, setTradeMode] = useState<"retail" | "wholesale" | "both">("retail");
  const [conflictPolicy, setConflictPolicy] = useState<"skip" | "merge" | "rename">("skip");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);

  async function loadStatus() {
    setLoading(true);
    try {
      const res = await fetch("/api/inventory/templates");
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to load business nature", "error");
        return;
      }
      setStatus(data.status);
      if (data.status?.primaryNature) {
        setPrimary(data.status.primaryNature);
      }
      setSecondary(data.status?.secondaryNatures || []);
      setTradeMode(data.status?.tradeMode || "retail");
    } catch {
      showToast("Network error loading business nature", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePreview() {
    const codes = [primary, ...secondary].join(",");
    const res = await fetch(`/api/inventory/templates?codes=${encodeURIComponent(codes)}`);
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to preview template", "error");
      return;
    }
    setPreview(data.preview);
  }

  async function handleApply() {
    setApplying(true);
    try {
      const res = await fetch("/api/inventory/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryNature: primary,
          secondaryNatures: secondary,
          tradeMode,
          conflictPolicy,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to apply industry template", "error");
        return;
      }
      setStatus(data.status);
      setPreview(null);
      showToast(
        `Template applied: +${data.summary.groupsAdded} groups, +${data.summary.categoriesAdded} categories, +${data.summary.unitsAdded} units`,
        "success"
      );
    } catch {
      showToast("Network error applying template", "error");
    } finally {
      setApplying(false);
    }
  }

  function toggleSecondary(code: BusinessNatureCode) {
    if (code === primary) return;
    setSecondary((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 text-xs text-[#667085]">
        Loading Nature of Business configuration...
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 space-y-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4 dark:border-slate-800">
        <div>
          <h3 className="text-[15px] font-semibold text-[#172033] dark:text-slate-100 flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#3478F6]" />
            Nature of Business &amp; Industry Templates
          </h3>
          <p className="text-[12px] text-[#667085] dark:text-slate-400">
            Configure primary and secondary industries. Applying templates adds missing groups, categories, and units without touching existing stock or transactions.
          </p>
        </div>
        {status && (
          <CustomBadge tone={status.setupCompleted ? "green" : "orange"}>
            {status.setupCompleted ? "Setup Complete" : "Pending Setup"}
          </CustomBadge>
        )}
      </div>

      {status && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <div className="rounded-xl bg-[#F7F8FA] dark:bg-slate-800/60 p-3">
            <p className="text-[#667085]">Stock Groups</p>
            <p className="text-base font-bold">{status.counts.groups}</p>
          </div>
          <div className="rounded-xl bg-[#F7F8FA] dark:bg-slate-800/60 p-3">
            <p className="text-[#667085]">Categories</p>
            <p className="text-base font-bold">{status.counts.categories}</p>
          </div>
          <div className="rounded-xl bg-[#F7F8FA] dark:bg-slate-800/60 p-3">
            <p className="text-[#667085]">Units</p>
            <p className="text-base font-bold">{status.counts.units}</p>
          </div>
          <div className="rounded-xl bg-[#F7F8FA] dark:bg-slate-800/60 p-3">
            <p className="text-[#667085]">Conversions</p>
            <p className="text-base font-bold">{status.counts.conversions}</p>
          </div>
          <div className="rounded-xl bg-[#F7F8FA] dark:bg-slate-800/60 p-3">
            <p className="text-[#667085]">Existing Products</p>
            <p className="text-base font-bold">{status.counts.products}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <label className="mb-1 block font-semibold">Primary Business Nature</label>
          <select
            value={primary}
            disabled={!canManage}
            onChange={(e) => {
              const next = e.target.value as BusinessNatureCode;
              setPrimary(next);
              setSecondary((prev) => prev.filter((c) => c !== next));
            }}
            className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 dark:border-slate-700 dark:bg-slate-800"
          >
            {BUSINESS_NATURE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block font-semibold">Trade Mode</label>
          <select
            value={tradeMode}
            disabled={!canManage}
            onChange={(e) => setTradeMode(e.target.value as "retail" | "wholesale" | "both")}
            className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="retail">Retail</option>
            <option value="wholesale">Wholesale</option>
            <option value="both">Both (Retail &amp; Wholesale)</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block font-semibold">Existing Record Conflict Policy</label>
          <select
            value={conflictPolicy}
            disabled={!canManage}
            onChange={(e) => setConflictPolicy(e.target.value as "skip" | "merge" | "rename")}
            className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="skip">Skip existing (preserve all)</option>
            <option value="merge">Merge metadata into existing</option>
            <option value="rename">Rename new conflicting entries</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold">Secondary Business Natures (Optional)</p>
        <div className="flex flex-wrap gap-2">
          {BUSINESS_NATURE_OPTIONS.filter((o) => o.code !== primary).map((opt) => {
            const selected = secondary.includes(opt.code);
            return (
              <button
                key={opt.code}
                type="button"
                disabled={!canManage}
                onClick={() => toggleSecondary(opt.code)}
                className={`rounded-full px-3 py-1 text-xs font-medium border transition cursor-pointer ${
                  selected
                    ? "bg-[#EFF6FF] border-[#3478F6] text-[#3478F6]"
                    : "bg-[#F7F8FA] border-[#EAECF0] text-[#475467] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {selected ? "✓ " : "+ "}
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {status && status.appliedTemplates.length > 0 && (
        <div className="text-xs space-y-1">
          <p className="font-semibold text-[#344054] dark:text-slate-300">Applied Template History</p>
          <div className="flex flex-wrap gap-2">
            {status.appliedTemplates.map((t) => (
              <span
                key={t.code}
                className="inline-flex items-center gap-1 rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-medium text-[#065F46]"
              >
                <CheckCircle2 className="h-3 w-3" />
                {t.code} (v{t.version})
              </span>
            ))}
          </div>
        </div>
      )}

      {canManage && (
        <div className="flex flex-wrap gap-2 pt-2">
          <CustomButton variant="secondary" size="sm" onClick={() => void handlePreview()}>
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              Preview Template Changes
            </span>
          </CustomButton>
          <CustomButton size="sm" disabled={applying} onClick={() => void handleApply()}>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              {applying ? "Applying..." : "Apply Selected Templates"}
            </span>
          </CustomButton>
        </div>
      )}

      {preview && (
        <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] dark:border-slate-800 dark:bg-slate-800/50 p-4 text-xs space-y-2">
          <p className="font-bold text-[#172033] dark:text-slate-100">
            Preview ({preview.templates.map((t) => `${t.label} v${t.version}`).join(" + ")})
          </p>
          <p className="text-[#475467] dark:text-slate-300">
            • Groups: {preview.groups.filter((g) => !g.exists).length} new,{" "}
            {preview.conflicts.groups.length} existing
          </p>
          <p className="text-[#475467] dark:text-slate-300">
            • Categories: {preview.categories.filter((c) => !c.exists).length} new,{" "}
            {preview.conflicts.categories.length} existing
          </p>
          <p className="text-[#475467] dark:text-slate-300">
            • Units: {preview.units.filter((u) => !u.exists).length} new,{" "}
            {preview.conflicts.units.length} existing • Conversions: {preview.conversions.length}
          </p>
        </div>
      )}
    </div>
  );
}
