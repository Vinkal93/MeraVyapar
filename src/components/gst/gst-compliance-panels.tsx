"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, Printer, Upload } from "lucide-react";
import {
  CustomBadge,
  CustomButton,
  CustomTable,
  EmptyState,
} from "@/components/ui/primitives";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { Pagination } from "@/components/ui/pagination";
import type { GstReportKey } from "@/lib/gst-service";

const GST_REPORT_OPTIONS: Array<{ value: GstReportKey; label: string }> = [
  { value: "gst_sales_register", label: "1. GST Sales Register" },
  { value: "gst_purchase_register", label: "2. GST Purchase Register" },
  { value: "cgst_summary", label: "3. CGST Summary" },
  { value: "sgst_summary", label: "4. SGST Summary" },
  { value: "igst_summary", label: "5. IGST Summary" },
  { value: "cess_summary", label: "6. Cess Summary" },
  { value: "hsn_summary", label: "7. HSN-wise Summary" },
  { value: "rate_summary", label: "8. Tax Rate-wise Summary" },
  { value: "itc_report", label: "9. Input Tax Credit Report" },
  { value: "output_tax_report", label: "10. Output Tax Report" },
  { value: "itc_reconciliation", label: "11. ITC Reconciliation" },
  { value: "gst_liability", label: "12. GST Liability Report" },
  { value: "gstr1_prep", label: "13. GSTR-1 Preparation Report" },
  { value: "gstr3b_prep", label: "14. GSTR-3B Preparation Report" },
  { value: "einvoice_register", label: "15. E-Invoice Register" },
  { value: "eway_bill_register", label: "16. E-Way Bill Register" },
  { value: "credit_note_register", label: "17. Credit Note Register" },
  { value: "debit_note_register", label: "18. Debit Note Register" },
];

export function ItcPanel({
  fy,
  period,
  items,
  canManageItc,
  onRefresh,
}: {
  fy: string;
  period: string;
  items: Array<Record<string, unknown>>;
  canManageItc: boolean;
  onRefresh: (next: Array<Record<string, unknown>>) => void;
}) {
  const { showToast } = useToast();
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [eligibility, setEligibility] = useState<
    "eligible" | "ineligible" | "pending_review" | "reversed"
  >("eligible");
  const [reversalAmount, setReversalAmount] = useState("0");
  const [reason, setReason] = useState("");

  async function submitItcUpdate() {
    if (!editing) return;
    const res = await fetch("/api/gst/itc", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itcId: editing.id,
        eligibility,
        reversalAmount: Number(reversalAmount),
        reason,
        fy,
        period,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to update ITC", "error");
      return;
    }
    onRefresh(data.items);
    setEditing(null);
    setReason("");
    showToast("ITC classification updated and audited.", "success");
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-4 py-3 text-[12px] text-[#475467]">
        Purchases start as <strong>Pending Review</strong> and are never auto-claimed as eligible ITC without authorization & reconciliation.
      </div>

      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
        {items.length === 0 ? (
          <EmptyState
            title="No purchase GST records in this period"
            description="Confirmed purchases with GST appear here for ITC eligibility review."
          />
        ) : (
          <CustomTable
            headers={[
              "Bill No",
              "Supplier",
              "GSTIN",
              "Date",
              "Taxable",
              "CGST / SGST / IGST",
              "Eligibility",
              "Recon",
              "Action",
            ]}
          >
            {items.map((r) => (
              <tr key={String(r.id)}>
                <td className="px-4 py-3 font-mono text-[12px] font-semibold">
                  {String(r.bill_no)}
                </td>
                <td className="px-4 py-3">{String(r.supplier_name || "—")}</td>
                <td className="px-4 py-3 font-mono text-[12px]">
                  {String(r.supplier_gstin || "Unregistered")}
                </td>
                <td className="px-4 py-3 text-[12px] text-[#667085]">
                  {String(r.invoice_date)}
                </td>
                <td className="px-4 py-3">₹{Number(r.taxable_value).toLocaleString("en-IN")}</td>
                <td className="px-4 py-3 text-[12px]">
                  ₹{Number(r.cgst)} / ₹{Number(r.sgst)} / ₹{Number(r.igst)}
                </td>
                <td className="px-4 py-3">
                  <CustomBadge
                    tone={
                      r.eligibility === "eligible"
                        ? "green"
                        : r.eligibility === "ineligible" || r.eligibility === "reversed"
                        ? "red"
                        : "orange"
                    }
                  >
                    {String(r.eligibility)}
                  </CustomBadge>
                </td>
                <td className="px-4 py-3">
                  <CustomBadge
                    tone={
                      r.reconciliation_status === "matched"
                        ? "green"
                        : r.reconciliation_status === "mismatched"
                        ? "red"
                        : "neutral"
                    }
                  >
                    {String(r.reconciliation_status)}
                  </CustomBadge>
                </td>
                <td className="px-4 py-3">
                  {canManageItc ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(r);
                        setEligibility(
                          (r.eligibility as "eligible" | "ineligible" | "pending_review" | "reversed") ||
                            "eligible"
                        );
                        setReversalAmount(String(r.reversal_amount ?? 0));
                        setReason(String(r.reason ?? ""));
                      }}
                      className="text-[12px] font-semibold text-[#3478F6] hover:underline"
                    >
                      Review
                    </button>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </CustomTable>
        )}
      </div>

      <CustomModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Review ITC Eligibility"
      >
        <div className="space-y-3 text-[13px]">
          <div>
            <label className="mb-1 block text-[12px] font-medium">Eligibility Status</label>
            <CustomDropdown
              options={[
                { value: "eligible", label: "Eligible ITC" },
                { value: "ineligible", label: "Ineligible (Blocked Credit)" },
                { value: "pending_review", label: "Pending Review" },
                { value: "reversed", label: "Reversed ITC" },
              ]}
              value={eligibility}
              onChange={(v) =>
                setEligibility(v as "eligible" | "ineligible" | "pending_review" | "reversed")
              }
            />
          </div>
          {eligibility === "reversed" ? (
            <div>
              <label className="mb-1 block text-[12px] font-medium">Reversal Amount (₹)</label>
              <input
                type="number"
                value={reversalAmount}
                onChange={(e) => setReversalAmount(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
              />
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-[12px] font-medium">
              Audit Reason (Required)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Verified in GSTR-2B"
              className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <CustomButton variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </CustomButton>
            <CustomButton onClick={() => void submitItcUpdate()}>Save Review</CustomButton>
          </div>
        </div>
      </CustomModal>
    </div>
  );
}

export function ReturnsPanel({
  fy,
  period,
  gstr1,
  gstr3b,
  canExport,
}: {
  fy: string;
  period: string;
  gstr1: Record<string, unknown> | null;
  gstr3b: Record<string, unknown> | null;
  canExport: boolean;
}) {
  const counts = (gstr1?.counts as Record<string, number>) || {};
  const warnings = (gstr1?.warnings as string[]) || [];
  const t31 = (gstr3b?.table3_1 as Record<string, number>) || {};
  const t4 = (gstr3b?.table4_itc as Record<string, number>) || {};

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-[12px] text-[#B54708]">
        <strong>Important Compliance Notice:</strong> Generating GSTR-1 JSON or GSTR-3B summaries prepares your data for review only. It does <strong>not</strong> file returns with the GST portal.
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[15px] font-semibold text-[#172033]">
                GSTR-1 Preparation (Outward Supplies)
              </h3>
              <p className="text-[12px] text-[#667085]">
                Status: Draft Preparation (Not Filed)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3 py-2 text-[12px] font-semibold text-[#172033] hover:bg-[#F7F8FA] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Export GSTR PDF
              </button>
              {canExport ? (
                <a
                  href={`/api/gst/returns?fy=${encodeURIComponent(fy)}&period=${encodeURIComponent(period)}&download=gstr1_json`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#172033] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Download className="h-3.5 w-3.5" />
                  GSTR-1 JSON
                </a>
              ) : null}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
            <div className="rounded-xl bg-[#F7F8FA] p-3">
              <p className="text-[11px] text-[#667085]">B2B Invoices</p>
              <p className="text-[18px] font-bold text-[#172033]">{counts.b2b ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#F7F8FA] p-3">
              <p className="text-[11px] text-[#667085]">B2C Invoices</p>
              <p className="text-[18px] font-bold text-[#172033]">{counts.b2c ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#F7F8FA] p-3">
              <p className="text-[11px] text-[#667085]">Credit / Debit Notes</p>
              <p className="text-[18px] font-bold text-[#172033]">{counts.cdnr ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#F7F8FA] p-3">
              <p className="text-[11px] text-[#667085]">HSN Summary Groups</p>
              <p className="text-[18px] font-bold text-[#172033]">{counts.hsnGroups ?? 0}</p>
            </div>
          </div>

          {warnings.length > 0 ? (
            <div className="mt-4 space-y-1 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-3 text-[12px] text-[#B42318]">
              {warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
          <h3 className="text-[15px] font-semibold text-[#172033]">
            GSTR-3B Preparation Summary
          </h3>
          <p className="text-[12px] text-[#667085]">
            Estimated summary for professional review before portal filing.
          </p>

          <div className="mt-4 space-y-2.5 text-[13px]">
            <div className="flex justify-between rounded-xl bg-[#F7F8FA] px-3.5 py-2.5">
              <span>3.1 Outward Taxable Supplies</span>
              <strong>₹{(t31.outwardTaxableSupplies ?? 0).toLocaleString("en-IN")}</strong>
            </div>
            <div className="flex justify-between rounded-xl bg-[#F7F8FA] px-3.5 py-2.5">
              <span>3.1 Output CGST / SGST / IGST</span>
              <strong>
                ₹{(t31.cgstPayable ?? 0).toLocaleString("en-IN")} / ₹
                {(t31.sgstPayable ?? 0).toLocaleString("en-IN")} / ₹
                {(t31.igstPayable ?? 0).toLocaleString("en-IN")}
              </strong>
            </div>
            <div className="flex justify-between rounded-xl bg-[#F7F8FA] px-3.5 py-2.5">
              <span>4. Eligible ITC (Verified)</span>
              <strong className="text-[#027A48]">
                ₹{(t4.eligibleItc ?? 0).toLocaleString("en-IN")}
              </strong>
            </div>
            <div className="flex justify-between rounded-xl bg-[#F7F8FA] px-3.5 py-2.5">
              <span>4. Pending Review / Ineligible ITC</span>
              <strong className="text-[#B54708]">
                ₹{(t4.pendingReviewItc ?? 0).toLocaleString("en-IN")} / ₹
                {(t4.ineligibleItc ?? 0).toLocaleString("en-IN")}
              </strong>
            </div>
            <div className="flex justify-between rounded-xl border border-[#E3EEFF] bg-[#F4F8FF] px-3.5 py-3">
              <span className="font-semibold text-[#172033]">Net Estimated Tax Liability</span>
              <strong className="text-[15px] text-[#3478F6]">
                ₹{Number(gstr3b?.netTaxLiability ?? 0).toLocaleString("en-IN")}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReconciliationPanel({
  items,
  onReconciled,
}: {
  items: Array<Record<string, unknown>>;
  onReconciled: (next: Array<Record<string, unknown>>) => void;
}) {
  const { showToast } = useToast();
  const [reconType, setReconType] = useState<"gstr2b" | "gstr1">("gstr2b");
  const [returnPeriod, setReturnPeriod] = useState(
    new Date().toISOString().slice(0, 7)
  );
  const [csvText, setCsvText] = useState(
    "invoiceNo,gstin,invoiceDate,taxableValue,taxAmount\n"
  );

  async function runReconcile() {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      showToast("Paste CSV header and at least one data row.", "error");
      return;
    }
    const rows = lines.slice(1).map((line) => {
      const [invoiceNo, gstin, invoiceDate, taxableValue, taxAmount] = line.split(",");
      return {
        invoiceNo: (invoiceNo || "").trim(),
        gstin: (gstin || "").trim(),
        invoiceDate: (invoiceDate || "").trim(),
        taxableValue: Number(taxableValue || 0),
        taxAmount: Number(taxAmount || 0),
      };
    });

    const res = await fetch("/api/gst/reconciliation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reconType, returnPeriod, rows }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Reconciliation failed", "error");
      return;
    }
    onReconciled(data.items);
    showToast(
      `Reconciled ${data.summary.totalImported} rows (${data.summary.matched} matched, ${data.summary.mismatched} mismatched).`,
      "success"
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
        <h3 className="text-[15px] font-semibold text-[#172033]">
          Import GSTR-2B / GSTR-1 Statement for Reconciliation
        </h3>
        <p className="mt-0.5 text-[12px] text-[#667085]">
          Original invoices are never altered automatically; mismatches are flagged for authorized review.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <CustomDropdown
            options={[
              { value: "gstr2b", label: "Purchase Register vs GSTR-2B" },
              { value: "gstr1", label: "Sales Register vs GSTR-1" },
            ]}
            value={reconType}
            onChange={(v) => setReconType(v as "gstr2b" | "gstr1")}
          />
          <input
            type="month"
            value={returnPeriod}
            onChange={(e) => setReturnPeriod(e.target.value)}
            className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
          />
          <CustomButton onClick={() => void runReconcile()}>
            <Upload className="h-3.5 w-3.5" />
            Run Reconciliation
          </CustomButton>
        </div>

        <textarea
          rows={4}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="mt-3 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 font-mono text-[12px]"
        />
      </div>

      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
        <CustomTable
          headers={[
            "Type",
            "Period",
            "Ref No",
            "Ext Tax",
            "Internal Tax",
            "Status",
            "Notes",
          ]}
        >
          {items.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-6 text-center text-[13px] text-[#98A2B3]">
                No reconciliation records yet.
              </td>
            </tr>
          ) : (
            items.map((r) => (
              <tr key={String(r.id)}>
                <td className="px-4 py-3 font-semibold uppercase">{String(r.recon_type)}</td>
                <td className="px-4 py-3">{String(r.return_period)}</td>
                <td className="px-4 py-3 font-mono text-[12px]">{String(r.external_ref)}</td>
                <td className="px-4 py-3">₹{Number(r.external_tax)}</td>
                <td className="px-4 py-3">₹{Number(r.internal_tax)}</td>
                <td className="px-4 py-3">
                  <CustomBadge tone={r.match_status === "matched" ? "green" : "red"}>
                    {String(r.match_status)}
                  </CustomBadge>
                </td>
                <td className="px-4 py-3 text-[12px] text-[#667085]">{String(r.notes)}</td>
              </tr>
            ))
          )}
        </CustomTable>
      </div>
    </div>
  );
}

export function GstReportsPanel({
  fy,
  period,
  canExport,
}: {
  fy: string;
  period: string;
  canExport: boolean;
}) {
  const [reportKey, setReportKey] = useState<GstReportKey>("gst_sales_register");
  const [report, setReport] = useState<{
    title: string;
    columns: string[];
    rows: Array<Array<string | number>>;
    totalCount: number;
    page: number;
    pageSize: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadReport(key = reportKey, page = 1, pageSize = 20) {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/gst?mode=report&reportKey=${key}&fy=${encodeURIComponent(fy)}&period=${encodeURIComponent(period)}&page=${page}&pageSize=${pageSize}`
      );
      if (!res.ok) return;
      const data = await res.json();
      setReport(data.report);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-72">
            <CustomDropdown
              options={GST_REPORT_OPTIONS}
              value={reportKey}
              onChange={(val) => {
                const k = val as GstReportKey;
                setReportKey(k);
                void loadReport(k, 1);
              }}
            />
          </div>
          <CustomButton size="sm" variant="secondary" onClick={() => void loadReport()}>
            {loading ? "Loading..." : "Generate Report"}
          </CustomButton>
        </div>

        <div className="flex items-center gap-2">
          {canExport ? (
            <>
              <a
                href={`/api/gst/export?reportKey=${reportKey}&fy=${encodeURIComponent(fy)}&period=${encodeURIComponent(period)}&format=csv`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] px-3 py-1.5 text-[12px] font-semibold text-[#344054] hover:bg-[#F7F8FA]"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </a>
              <a
                href={`/api/gst/export?reportKey=${reportKey}&fy=${encodeURIComponent(fy)}&period=${encodeURIComponent(period)}&format=excel`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] px-3 py-1.5 text-[12px] font-semibold text-[#344054] hover:bg-[#F7F8FA]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel
              </a>
            </>
          ) : null}
          <CustomButton size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </CustomButton>
        </div>
      </div>

      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
        {!report ? (
          <EmptyState
            title="Select a GST report and click Generate Report"
            description="All 18 compliance registers and tax summaries are computed from real database records."
          />
        ) : report.rows.length === 0 ? (
          <EmptyState
            title={`No records in ${report.title}`}
            description="No finalized transactions found for the selected Financial Year and Tax Period."
          />
        ) : (
          <>
            <CustomTable headers={report.columns}>
              {report.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((cell, j) => (
                    <td key={j} className="px-4 py-3 text-[13px] text-[#344054]">
                      {typeof cell === "number" ? cell.toLocaleString("en-IN") : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </CustomTable>
            <div className="mt-4">
              <Pagination
                page={report.page}
                pageSize={report.pageSize}
                total={report.totalCount}
                itemLabel="rows"
                onPageChange={(p) => void loadReport(reportKey, p, report.pageSize)}
                onPageSizeChange={(s) => void loadReport(reportKey, 1, s)}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
