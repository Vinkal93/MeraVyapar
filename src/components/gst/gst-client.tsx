"use client";

import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileCheck2,
  IndianRupee,
  RefreshCw,
  Settings,
  Truck,
} from "lucide-react";
import {
  CustomBadge,
  CustomButton,
  CustomTable,
  EmptyState,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";
import { ChartCard, StatCard } from "@/components/ui/stat-card";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { useToast } from "@/components/ui/custom-modal";
import type { GstBusinessConfig } from "@/lib/gst-service";
import { GstSettingsPanel } from "./gst-settings-panel";
import {
  GstReportsPanel,
  ItcPanel,
  ReconciliationPanel,
  ReturnsPanel,
} from "./gst-compliance-panels";

type GstTab =
  | "overview"
  | "settings"
  | "transactions"
  | "sales_gst"
  | "purchase_gst"
  | "itc"
  | "output_tax"
  | "returns"
  | "einvoice"
  | "eway_bill"
  | "reconciliation"
  | "reports";

const NAV_SECTIONS: Array<{ key: GstTab; label: string }> = [
  { key: "overview", label: "GST Overview" },
  { key: "settings", label: "GST Settings" },
  { key: "transactions", label: "Tax Transactions" },
  { key: "sales_gst", label: "Sales GST" },
  { key: "purchase_gst", label: "Purchase GST" },
  { key: "itc", label: "Input Tax Credit" },
  { key: "output_tax", label: "Output Tax" },
  { key: "returns", label: "GST Returns" },
  { key: "einvoice", label: "E-Invoice" },
  { key: "eway_bill", label: "E-Way Bill" },
  { key: "reconciliation", label: "GST Reconciliation" },
  { key: "reports", label: "Tax Reports" },
];

const FY_OPTIONS = [
  { value: "2026-27", label: "FY 2026-27" },
  { value: "2025-26", label: "FY 2025-26" },
  { value: "2024-25", label: "FY 2024-25" },
];

const PERIOD_OPTIONS = [
  { value: "full_year", label: "Full Year" },
  { value: "2026-12", label: "Dec 2026" },
  { value: "2026-11", label: "Nov 2026" },
  { value: "2026-10", label: "Oct 2026" },
  { value: "2026-09", label: "Sep 2026" },
  { value: "2026-08", label: "Aug 2026" },
  { value: "2026-07", label: "Jul 2026" },
  { value: "2026-06", label: "Jun 2026" },
  { value: "2026-05", label: "May 2026" },
  { value: "2026-04", label: "Apr 2026" },
];

export interface GstOverviewData {
  config: GstBusinessConfig;
  periodLabel: string;
  outputGst: number;
  inputGst: number;
  eligibleItc: number;
  ineligibleItc: number;
  pendingItc: number;
  reversedItc: number;
  netEstimatedLiability: number;
  taxableTurnover: number;
  exemptTurnover: number;
  isEstimatedOnly: boolean;
  breakdown: {
    outCgst: number;
    outSgst: number;
    outIgst: number;
    outCess: number;
    inCgst: number;
    inSgst: number;
    inIgst: number;
    inCess: number;
  };
  monthlyTrend: Array<{
    month: string;
    outputGst: number;
    inputGst: number;
    netLiability: number;
  }>;
  rateDistribution: Array<{
    rate: number;
    tax_amount: number;
    taxable_value: number;
  }>;
  missingHsnCount: number;
}

function formatInr(val: number): string {
  return `₹${Number(val || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

export function GstClient({
  businessName,
  initialOverview,
  initialRules,
  initialHsn,
  initialMissingHsn,
  canManageSettings,
  canManageRules,
  canManageItc,
  canExport,
  canEinvoice,
  canEwayBill,
}: {
  businessName: string;
  initialOverview: GstOverviewData;
  initialRules: Array<Record<string, unknown>>;
  initialHsn: Array<Record<string, unknown>>;
  initialMissingHsn: Array<Record<string, unknown>>;
  canManageSettings: boolean;
  canManageRules: boolean;
  canManageItc: boolean;
  canExport: boolean;
  canEinvoice: boolean;
  canEwayBill: boolean;
}) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<GstTab>("overview");
  const [fy, setFy] = useState(initialOverview.config.financial_year || "2026-27");
  const [period, setPeriod] = useState("full_year");

  const [overview, setOverview] = useState<GstOverviewData>(initialOverview);
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [itcItems, setItcItems] = useState<Array<Record<string, unknown>>>([]);
  const [gstr1, setGstr1] = useState<Record<string, unknown> | null>(null);
  const [gstr3b, setGstr3b] = useState<Record<string, unknown> | null>(null);
  const [einvoices, setEinvoices] = useState<Array<Record<string, unknown>>>([]);
  const [ewayBills, setEwayBills] = useState<Array<Record<string, unknown>>>([]);
  const [reconItems, setReconItems] = useState<Array<Record<string, unknown>>>([]);

  const [einvInvoiceId, setEinvInvoiceId] = useState("");
  const [ewbForm, setEwbForm] = useState({
    documentId: "",
    documentNumber: "",
    consignmentValue: "50000",
    transporterName: "",
    vehicleNumber: "",
    transportMode: "road",
    distanceKm: "50",
    dispatchFrom: "",
    shipTo: "",
  });

  async function refreshSection(nextTab = tab, nextFy = fy, nextPeriod = period) {
    if (nextTab === "overview" || nextTab === "output_tax") {
      const res = await fetch(
        `/api/gst?mode=overview&fy=${encodeURIComponent(nextFy)}&period=${encodeURIComponent(nextPeriod)}`
      );
      if (res.ok) {
        const d = await res.json();
        setOverview(d.overview);
      }
    }
    if (
      nextTab === "transactions" ||
      nextTab === "sales_gst" ||
      nextTab === "purchase_gst" ||
      nextTab === "output_tax"
    ) {
      const type =
        nextTab === "sales_gst" || nextTab === "output_tax"
          ? "sales"
          : nextTab === "purchase_gst"
          ? "purchase"
          : "all";
      const res = await fetch(
        `/api/gst?mode=transactions&type=${type}&fy=${encodeURIComponent(nextFy)}&period=${encodeURIComponent(nextPeriod)}`
      );
      if (res.ok) {
        const d = await res.json();
        setTransactions(d.items);
      }
    }
    if (nextTab === "itc") {
      const res = await fetch(
        `/api/gst/itc?fy=${encodeURIComponent(nextFy)}&period=${encodeURIComponent(nextPeriod)}`
      );
      if (res.ok) {
        const d = await res.json();
        setItcItems(d.items);
      }
    }
    if (nextTab === "returns") {
      const res = await fetch(
        `/api/gst/returns?fy=${encodeURIComponent(nextFy)}&period=${encodeURIComponent(nextPeriod)}`
      );
      if (res.ok) {
        const d = await res.json();
        setGstr1(d.gstr1);
        setGstr3b(d.gstr3b);
      }
    }
    if (nextTab === "einvoice") {
      const res = await fetch("/api/gst/einvoice");
      if (res.ok) {
        const d = await res.json();
        setEinvoices(d.items);
      }
    }
    if (nextTab === "eway_bill") {
      const res = await fetch("/api/gst/eway-bill");
      if (res.ok) {
        const d = await res.json();
        setEwayBills(d.items);
      }
    }
    if (nextTab === "reconciliation") {
      const res = await fetch("/api/gst/reconciliation");
      if (res.ok) {
        const d = await res.json();
        setReconItems(d.items);
      }
    }
  }

  async function submitEinvoice() {
    if (!einvInvoiceId.trim()) {
      showToast("Enter a Sales Invoice ID.", "error");
      return;
    }
    const res = await fetch("/api/gst/einvoice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ salesInvoiceId: einvInvoiceId.trim() }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "E-Invoice request failed", "error");
      return;
    }
    setEinvoices(d.items);
    showToast(d.result?.message || "E-Invoice processed.", "info");
  }

  async function submitEwayBill() {
    const res = await fetch("/api/gst/eway-bill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentType: "tax_invoice",
        documentId: ewbForm.documentId || `doc_${Date.now()}`,
        documentNumber: ewbForm.documentNumber,
        consignmentValue: Number(ewbForm.consignmentValue),
        transporterName: ewbForm.transporterName,
        vehicleNumber: ewbForm.vehicleNumber,
        transportMode: ewbForm.transportMode,
        distanceKm: Number(ewbForm.distanceKm),
        dispatchFrom: ewbForm.dispatchFrom,
        shipTo: ewbForm.shipTo,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "E-Way Bill request failed", "error");
      return;
    }
    setEwayBills(d.items);
    showToast(d.result?.message || "E-Way Bill processed.", "info");
  }

  const maxTrend = Math.max(
    ...overview.monthlyTrend.map((m) => Math.max(m.outputGst, m.inputGst, m.netLiability)),
    1
  );

  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeading
          title="GST & Tax"
          subtitle={`${businessName} • Manage GST configuration, tax transactions, input credits and compliance reports.`}
          actions={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <div className="w-32">
                <CustomDropdown
                  options={FY_OPTIONS}
                  value={fy}
                  onChange={(val) => {
                    setFy(val);
                    void refreshSection(tab, val, period);
                  }}
                />
              </div>
              <div className="w-32">
                <CustomDropdown
                  options={PERIOD_OPTIONS}
                  value={period}
                  onChange={(val) => {
                    setPeriod(val);
                    void refreshSection(tab, fy, val);
                  }}
                />
              </div>
              <CustomButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  setTab("settings");
                }}
              >
                <Settings className="h-3.5 w-3.5" />
                GST Settings
              </CustomButton>
              {canExport ? (
                <CustomButton
                  size="sm"
                  variant="secondary"
                  onClick={() => setTab("reports")}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Reports
                </CustomButton>
              ) : null}
              <CustomButton
                size="sm"
                variant="secondary"
                onClick={() => void refreshSection()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </CustomButton>
            </div>
          }
        />

        {/* 12-Section Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#EAECF0] bg-white p-2 shadow-[0_2px_10px_rgba(23,32,51,0.02)] print:hidden">
          {NAV_SECTIONS.map((s) => {
            const active = tab === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => {
                  setTab(s.key);
                  void refreshSection(s.key, fy, period);
                }}
                className={`rounded-xl px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  active
                    ? "bg-[#172033] text-white"
                    : "text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033]"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        {/* Overview KPIs */}
        {tab === "overview" ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#E3EEFF] bg-[#F4F8FF] px-4 py-2.5 text-[12px] text-[#175CD3]">
              <strong>Estimated Tax Summary ({overview.periodLabel}):</strong> Figures below reflect finalized sales and purchase transactions in Mera Vyapar and are distinct from filed government returns.
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Output GST"
                value={formatInr(overview.outputGst)}
                subtext={`CGST ${formatInr(overview.breakdown.outCgst)} • SGST ${formatInr(overview.breakdown.outSgst)} • IGST ${formatInr(overview.breakdown.outIgst)}`}
                tone="blue"
                icon={<ArrowUpRight className="h-5 w-5" />}
                details={{
                  source: "Confirmed Sales Invoices in selected period",
                  formula: "CGST + SGST + IGST + Cess on finalized outward supplies",
                  rows: [
                    { label: "CGST Payable", value: formatInr(overview.breakdown.outCgst) },
                    { label: "SGST / UTGST Payable", value: formatInr(overview.breakdown.outSgst) },
                    { label: "IGST Payable", value: formatInr(overview.breakdown.outIgst) },
                    { label: "Cess", value: formatInr(overview.breakdown.outCess) },
                  ],
                }}
              />
              <StatCard
                title="Input GST"
                value={formatInr(overview.inputGst)}
                subtext={`Eligible ITC: ${formatInr(overview.eligibleItc)}`}
                tone="green"
                icon={<ArrowDownLeft className="h-5 w-5" />}
                details={{
                  source: "Confirmed Purchase Bills & ITC Review Register",
                  rows: [
                    { label: "Input CGST", value: formatInr(overview.breakdown.inCgst) },
                    { label: "Input SGST", value: formatInr(overview.breakdown.inSgst) },
                    { label: "Input IGST", value: formatInr(overview.breakdown.inIgst) },
                    { label: "Eligible Verified ITC", value: formatInr(overview.eligibleItc) },
                    { label: "Pending Review ITC", value: formatInr(overview.pendingItc) },
                  ],
                }}
              />
              <StatCard
                title="Net GST Liability (Est.)"
                value={formatInr(overview.netEstimatedLiability)}
                subtext={`Pending ITC Review: ${formatInr(overview.pendingItc)}`}
                tone="orange"
                icon={<IndianRupee className="h-5 w-5" />}
                details={{
                  source: "Estimated liability before official GST portal filing",
                  formula: "MAX(0, Output GST - Eligible Verified ITC)",
                  rows: [
                    { label: "Total Output GST", value: formatInr(overview.outputGst) },
                    { label: "Less: Eligible ITC", value: formatInr(overview.eligibleItc) },
                    { label: "Net Estimated Payable", value: formatInr(overview.netEstimatedLiability) },
                  ],
                }}
              />
              <StatCard
                title="Total Taxable Turnover"
                value={formatInr(overview.taxableTurnover)}
                subtext={`Exempt/Zero: ${formatInr(overview.exemptTurnover)}`}
                tone="purple"
                icon={<FileCheck2 className="h-5 w-5" />}
                details={{
                  source: "Finalized sales invoices (subtotal minus returns)",
                  rows: [
                    { label: "Taxable Turnover", value: formatInr(overview.taxableTurnover) },
                    { label: "Exempt / Zero-Rated", value: formatInr(overview.exemptTurnover) },
                  ],
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <ChartCard title="Monthly Output vs Input GST & Net Liability">
                {overview.monthlyTrend.length === 0 ? (
                  <p className="py-12 text-center text-[13px] text-[#98A2B3]">
                    No monthly GST transactions recorded in {overview.periodLabel}.
                  </p>
                ) : (
                  <div className="flex h-48 items-end gap-3 overflow-x-auto pt-4">
                    {overview.monthlyTrend.map((m) => (
                      <div key={m.month} className="flex min-w-[60px] flex-1 flex-col items-center gap-1.5">
                        <div className="flex h-32 items-end gap-1">
                          <div
                            className="w-3 rounded-t bg-[#3478F6]"
                            style={{ height: `${Math.max(4, (m.outputGst / maxTrend) * 100)}%` }}
                            title={`Output: ${formatInr(m.outputGst)}`}
                          />
                          <div
                            className="w-3 rounded-t bg-[#10B981]"
                            style={{ height: `${Math.max(4, (m.inputGst / maxTrend) * 100)}%` }}
                            title={`Input: ${formatInr(m.inputGst)}`}
                          />
                          <div
                            className="w-3 rounded-t bg-[#F59E0B]"
                            style={{ height: `${Math.max(4, (m.netLiability / maxTrend) * 100)}%` }}
                            title={`Liability: ${formatInr(m.netLiability)}`}
                          />
                        </div>
                        <span className="text-[11px] text-[#667085]">{m.month}</span>
                      </div>
                    ))}
                  </div>
                )}
              </ChartCard>

              <ChartCard title="Tax Distribution by Rate & Supply Type">
                {overview.rateDistribution.length === 0 ? (
                  <p className="py-12 text-center text-[13px] text-[#98A2B3]">
                    No itemized tax rate breakdown available for this period.
                  </p>
                ) : (
                  <div className="space-y-3 pt-2">
                    {overview.rateDistribution.map((r) => (
                      <div key={r.rate} className="flex items-center justify-between rounded-xl bg-[#F7F8FA] px-3.5 py-2.5 text-[13px]">
                        <span className="font-semibold text-[#172033]">
                          {r.rate}% GST Slab
                        </span>
                        <span className="text-[#475467]">
                          Taxable: {formatInr(r.taxable_value)} • Tax: <strong>{formatInr(r.tax_amount)}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </ChartCard>
            </div>
          </div>
        ) : null}

        {tab === "settings" ? (
          <GstSettingsPanel
            initialConfig={overview.config}
            initialRules={initialRules}
            initialHsn={initialHsn}
            missingHsnProducts={initialMissingHsn}
            canManageSettings={canManageSettings}
            canManageRules={canManageRules}
            onConfigSaved={(cfg) => setOverview({ ...overview, config: cfg })}
          />
        ) : null}

        {tab === "transactions" ||
        tab === "sales_gst" ||
        tab === "purchase_gst" ||
        tab === "output_tax" ? (
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
            {transactions.length === 0 ? (
              <EmptyState
                title="No GST transactions found"
                description="Finalized sales and purchase invoices for the selected period appear here."
              />
            ) : (
              <CustomTable
                headers={[
                  "Direction",
                  "Doc No",
                  "Date",
                  "Party",
                  "GSTIN",
                  "Taxable",
                  "CGST / SGST / IGST",
                  "Total",
                ]}
              >
                {transactions.map((t) => (
                  <tr key={`${String(t.direction)}-${String(t.id)}`}>
                    <td className="px-4 py-3">
                      <CustomBadge
                        tone={String(t.direction).startsWith("Output") ? "blue" : "green"}
                      >
                        {String(t.direction)}
                      </CustomBadge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] font-semibold">
                      {String(t.doc_no)}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#667085]">
                      {String(t.doc_date)}
                    </td>
                    <td className="px-4 py-3">{String(t.party_name || "Walk-in")}</td>
                    <td className="px-4 py-3 font-mono text-[12px]">
                      {String(t.party_gstin || "Unregistered")}
                    </td>
                    <td className="px-4 py-3">{formatInr(Number(t.taxable_value))}</td>
                    <td className="px-4 py-3 text-[12px]">
                      {formatInr(Number(t.cgst_amount))} / {formatInr(Number(t.sgst_amount))} /{" "}
                      {formatInr(Number(t.igst_amount))}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatInr(Number(t.total_amount))}
                    </td>
                  </tr>
                ))}
              </CustomTable>
            )}
          </div>
        ) : null}

        {tab === "itc" ? (
          <ItcPanel
            fy={fy}
            period={period}
            items={itcItems}
            canManageItc={canManageItc}
            onRefresh={setItcItems}
          />
        ) : null}

        {tab === "returns" ? (
          <ReturnsPanel
            fy={fy}
            period={period}
            gstr1={gstr1}
            gstr3b={gstr3b}
            canExport={canExport}
          />
        ) : null}

        {tab === "einvoice" ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-[12px] text-[#B54708]">
              E-Invoice IRP generation prepares standard IRP JSON payloads. Live IRN & signed QR codes require configured IRP credentials (`GST_IRP_API_URL`, `GST_IRP_API_KEY`).
            </div>
            {canEinvoice ? (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#EAECF0] bg-white p-4">
                <input
                  type="text"
                  value={einvInvoiceId}
                  onChange={(e) => setEinvInvoiceId(e.target.value)}
                  placeholder="Sales Invoice ID (e.g. inv_...)"
                  className="h-9 min-w-[260px] flex-1 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                />
                <CustomButton size="sm" onClick={() => void submitEinvoice()}>
                  Prepare / Submit E-Invoice
                </CustomButton>
              </div>
            ) : null}
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
              <CustomTable headers={["Invoice No", "Customer", "GSTIN", "IRN", "Status", "Message"]}>
                {einvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-[13px] text-[#98A2B3]">
                      No E-Invoice requests yet.
                    </td>
                  </tr>
                ) : (
                  einvoices.map((e) => (
                    <tr key={String(e.id)}>
                      <td className="px-4 py-3 font-mono font-semibold">{String(e.invoice_number)}</td>
                      <td className="px-4 py-3">{String(e.customer_name || "—")}</td>
                      <td className="px-4 py-3 font-mono text-[12px]">{String(e.customer_gstin || "—")}</td>
                      <td className="px-4 py-3 font-mono text-[12px]">{String(e.irn || "—")}</td>
                      <td className="px-4 py-3">
                        <CustomBadge tone={e.status === "generated" ? "green" : e.status === "failed" ? "red" : "orange"}>
                          {String(e.status)}
                        </CustomBadge>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-[#667085]">
                        {String(e.error_message || "Issued")}
                      </td>
                    </tr>
                  ))
                )}
              </CustomTable>
            </div>
          </div>
        ) : null}

        {tab === "eway_bill" ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-[12px] text-[#B54708]">
              E-Way Bill workflow validates consignment details and prepares NIC payloads. Live EWB numbers require configured NIC/GSP credentials (`GST_EWB_API_URL`, `GST_EWB_API_KEY`).
            </div>
            {canEwayBill ? (
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#EAECF0] bg-white p-4 md:grid-cols-4">
                <input
                  type="text"
                  value={ewbForm.documentNumber}
                  onChange={(e) => setEwbForm({ ...ewbForm, documentNumber: e.target.value })}
                  placeholder="Invoice / Challan No"
                  className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                />
                <input
                  type="text"
                  value={ewbForm.dispatchFrom}
                  onChange={(e) => setEwbForm({ ...ewbForm, dispatchFrom: e.target.value })}
                  placeholder="Dispatch From (PIN/City)"
                  className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                />
                <input
                  type="text"
                  value={ewbForm.shipTo}
                  onChange={(e) => setEwbForm({ ...ewbForm, shipTo: e.target.value })}
                  placeholder="Ship To (PIN/City)"
                  className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
                />
                <CustomButton size="sm" onClick={() => void submitEwayBill()}>
                  <Truck className="h-3.5 w-3.5" />
                  Prepare E-Way Bill
                </CustomButton>
              </div>
            ) : null}
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
              <CustomTable headers={["Doc No", "EWB No", "Route", "Value", "Status", "Notes"]}>
                {ewayBills.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-[13px] text-[#98A2B3]">
                      No E-Way Bill records yet.
                    </td>
                  </tr>
                ) : (
                  ewayBills.map((w) => (
                    <tr key={String(w.id)}>
                      <td className="px-4 py-3 font-mono font-semibold">{String(w.document_number)}</td>
                      <td className="px-4 py-3 font-mono text-[12px]">{String(w.ewb_no || "—")}</td>
                      <td className="px-4 py-3 text-[12px]">{String(w.dispatch_from)} → {String(w.ship_to)}</td>
                      <td className="px-4 py-3">{formatInr(Number(w.consignment_value))}</td>
                      <td className="px-4 py-3">
                        <CustomBadge tone={w.status === "generated" ? "green" : w.status === "failed" ? "red" : "orange"}>
                          {String(w.status)}
                        </CustomBadge>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-[#667085]">{String(w.error_message || "Active")}</td>
                    </tr>
                  ))
                )}
              </CustomTable>
            </div>
          </div>
        ) : null}

        {tab === "reconciliation" ? (
          <ReconciliationPanel items={reconItems} onReconciled={setReconItems} />
        ) : null}

        {tab === "reports" ? (
          <GstReportsPanel fy={fy} period={period} canExport={canExport} />
        ) : null}
      </div>
    </PageContainer>
  );
}
