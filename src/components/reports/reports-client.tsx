"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Printer,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import {
  CustomBadge,
  CustomButton,
  CustomTable,
  EmptyState,
  LoadingSkeleton,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";
import { ChartCard, StatCard } from "@/components/ui/stat-card";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { Pagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/custom-modal";
import type { DateRangePreset } from "@/lib/dashboard-service";
import type {
  ReportKey,
  ReportResult,
  ReportsOverview,
} from "@/lib/reports-service";
import {
  ActivityLogClient,
  type AuditLogItem,
  type AuditSummaryData,
  type StaffActivityItem,
} from "./activity-log-client";
import { useLiveSync } from "@/components/app/live-sync-provider";
import {
  computeLiveAccountsDashboard,
  computeLiveDashboardSummary,
} from "@/lib/live-calc";
import { UniversalReportsHub } from "./universal-reports-hub";

const DATE_PRESET_OPTIONS: Array<{ value: DateRangePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7days", label: "Last 7 Days" },
  { value: "last30days", label: "Last 30 Days" },
  { value: "thisWeek", label: "This Week" },
  { value: "thisMonth", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
  { value: "thisYear", label: "This Year" },
  { value: "custom", label: "Custom Range" },
];

const REPORT_TABS: Array<{ key: ReportKey; label: string; financial?: boolean }> = [
  { key: "sales_summary", label: "Sales" },
  { key: "purchase_summary", label: "Purchase" },
  { key: "profit_loss", label: "Profit & Loss", financial: true },
  { key: "inventory_valuation", label: "Inventory" },
  { key: "customer_summary", label: "Customers" },
  { key: "supplier_summary", label: "Suppliers" },
  { key: "payment_summary", label: "Payments" },
  { key: "expense_summary", label: "Expenses" },
  { key: "gst_summary", label: "GST & Tax" },
];

function formatInr(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? "-" : ""}₹${formatted}`;
}

function formatCell(cell: string | number): string {
  if (typeof cell === "number") {
    return cell.toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    });
  }
  return cell;
}

function ReportBarChart({
  series,
}: {
  series: Array<{ label: string; value: number }>;
}) {
  if (!series || series.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-[13px] text-[#98A2B3]">
        No chart data available for this selection.
      </div>
    );
  }

  const maxVal = Math.max(...series.map((s) => Math.abs(s.value)), 1);

  return (
    <div className="space-y-3">
      <div className="flex h-48 items-end gap-2.5 overflow-x-auto pb-2 pt-4">
        {series.map((item, idx) => {
          const pct = Math.max(4, Math.round((Math.abs(item.value) / maxVal) * 100));
          const isNeg = item.value < 0;
          return (
            <div
              key={`${item.label}-${idx}`}
              className="flex min-w-[44px] flex-1 flex-col items-center gap-1.5"
            >
              <span className="text-[10px] font-semibold text-[#475467]">
                {Math.abs(item.value) >= 1000
                  ? `${isNeg ? "-" : ""}${(Math.abs(item.value) / 1000).toFixed(1)}k`
                  : item.value}
              </span>
              <div className="flex h-32 w-full max-w-[36px] items-end rounded-t-lg bg-[#F7F8FA]">
                <div
                  className={`w-full rounded-t-lg transition-all ${
                    isNeg ? "bg-[#F97066]" : "bg-[#3478F6]"
                  }`}
                  style={{ height: `${pct}%` }}
                  title={`${item.label}: ${formatInr(item.value)}`}
                />
              </div>
              <span
                className="w-full truncate text-center text-[11px] font-medium text-[#667085]"
                title={item.label}
              >
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReportsClient({
  businessName,
  initialOverview,
  initialReport,
  initialAuditSummary,
  initialAuditLogs,
  initialStaffSummary,
  canViewFinancial,
  canExport,
  canViewAudit,
  canViewStaff,
}: {
  businessName: string;
  initialOverview: ReportsOverview;
  initialReport: ReportResult;
  initialAuditSummary: AuditSummaryData;
  initialAuditLogs: {
    items: AuditLogItem[];
    total: number;
    page: number;
    pageSize: number;
  };
  initialStaffSummary: StaffActivityItem[];
  canViewFinancial: boolean;
  canExport: boolean;
  canViewAudit: boolean;
  canViewStaff: boolean;
}) {
  const { showToast } = useToast();
  const { syncData } = useLiveSync();
  const [section, setSection] = useState<"reports" | "audit">("reports");

  const [preset, setPreset] = useState<DateRangePreset>("thisMonth");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [showComparison, setShowComparison] = useState(true);
  const [activeKey, setActiveKey] = useState<ReportKey>(initialReport.key);

  const [overview, setOverview] = useState<ReportsOverview>(initialOverview);
  const [report, setReport] = useState<ReportResult>(initialReport);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!syncData) return;
    const dash = computeLiveDashboardSummary(syncData, preset, customStart, customEnd);
    const acc = computeLiveAccountsDashboard(syncData);
    setOverview((prev) => ({
      ...prev,
      totalSales: dash.totalSales,
      totalPurchases: dash.totalPurchase,
      grossProfit: canViewFinancial ? dash.exTaxSales - dash.totalPurchase : 0,
      netProfit: canViewFinancial ? dash.netProfit : 0,
      totalReceivables: acc.kpis.totalReceivables,
      totalPayables: acc.kpis.totalPayables,
      salesChangePct: dash.salesChangePct,
      purchaseChangePct: dash.purchaseChangePct,
      profitChangePct: canViewFinancial ? dash.profitChangePct : null,
    }));
  }, [syncData, preset, customStart, customEnd, canViewFinancial]);

  async function fetchReport(overrides?: {
    key?: ReportKey;
    preset?: DateRangePreset;
    start?: string;
    end?: string;
    page?: number;
    pageSize?: number;
  }) {
    const nextKey = overrides?.key ?? activeKey;
    const nextPreset = overrides?.preset ?? preset;
    const nextStart = overrides?.start ?? customStart;
    const nextEnd = overrides?.end ?? customEnd;
    const nextPage = overrides?.page ?? report.page;
    const nextPageSize = overrides?.pageSize ?? report.pageSize;

    if (nextPreset === "custom" && (!nextStart || !nextEnd)) {
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({
        type: nextKey,
        preset: nextPreset,
        page: String(nextPage),
        pageSize: String(nextPageSize),
      });
      if (nextPreset === "custom") {
        params.set("start", nextStart);
        params.set("end", nextEnd);
      }

      const res = await fetch(`/api/reports?${params.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Failed to load report", "error");
        return;
      }
      const data = await res.json();
      if (data.overview) setOverview(data.overview);
      if (data.report) setReport(data.report);
    } finally {
      setLoading(false);
    }
  }

  function handleExport(format: "csv" | "excel") {
    if (!canExport) {
      showToast("You do not have permission to export reports.", "error");
      return;
    }
    const params = new URLSearchParams({
      type: activeKey,
      preset,
      format,
    });
    if (preset === "custom" && customStart && customEnd) {
      params.set("start", customStart);
      params.set("end", customEnd);
    }
    const a = document.createElement("a");
    a.href = `/api/reports/export?${params.toString()}`;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  const visibleTabs = REPORT_TABS.filter(
    (t) => !t.financial || canViewFinancial
  );

  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeading
          title="Reports & Activity Log"
          subtitle={`${businessName} • Real-time financial analytics, GST summaries & immutable audit trail`}
          actions={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <div className="flex items-center rounded-xl border border-[#EAECF0] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setSection("reports")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                    section === "reports"
                      ? "bg-[#172033] text-white"
                      : "text-[#667085] hover:text-[#172033]"
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  Reports & Analytics
                </button>
                {canViewAudit ? (
                  <button
                    type="button"
                    onClick={() => setSection("audit")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                      section === "audit"
                        ? "bg-[#172033] text-white"
                        : "text-[#667085] hover:text-[#172033]"
                    }`}
                  >
                    <Activity className="h-3.5 w-3.5" />
                    Activity Log & Audit Trail
                  </button>
                ) : null}
              </div>
            </div>
          }
        />

        {section === "reports" ? (
          <div className="space-y-5">
            {/* Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)] print:hidden">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-44">
                  <CustomDropdown
                    options={DATE_PRESET_OPTIONS}
                    value={preset}
                    onChange={(val) => {
                      const next = val as DateRangePreset;
                      setPreset(next);
                      if (next !== "custom") {
                        void fetchReport({ preset: next, page: 1 });
                      }
                    }}
                  />
                </div>

                {preset === "custom" ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      aria-label="Report start date"
                      className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[12px] text-[#172033]"
                    />
                    <span className="text-[12px] text-[#98A2B3]">to</span>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      aria-label="Report end date"
                      className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[12px] text-[#172033]"
                    />
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => void fetchReport({ page: 1 })}
                    >
                      Apply
                    </CustomButton>
                  </div>
                ) : null}

                <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-medium text-[#475467]">
                  <input
                    type="checkbox"
                    checked={showComparison}
                    onChange={(e) => setShowComparison(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D0D5DD] accent-[#172033]"
                  />
                  Compare previous period
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canExport ? (
                  <>
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => handleExport("csv")}
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV
                    </CustomButton>
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => handleExport("excel")}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Excel
                    </CustomButton>
                  </>
                ) : null}
                <CustomButton
                  size="sm"
                  variant="secondary"
                  onClick={() => window.print()}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF
                </CustomButton>
              </div>
            </div>

            {/* 6 Overview KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                title="Total Sales"
                value={formatInr(overview.totalSales)}
                changePct={showComparison ? overview.salesChangePct : null}
                tone="blue"
                icon={<IndianRupee className="h-5 w-5" />}
              />
              <StatCard
                title="Total Purchases"
                value={formatInr(overview.totalPurchases)}
                changePct={showComparison ? overview.purchasesChangePct : null}
                tone="green"
                icon={<ShoppingBag className="h-5 w-5" />}
              />
              {canViewFinancial ? (
                <StatCard
                  title="Gross Profit"
                  value={formatInr(overview.grossProfit)}
                  subtext={
                    overview.profitProvisional
                      ? "Provisional (some items missing cost)"
                      : "Revenue minus COGS"
                  }
                  tone="purple"
                  icon={<TrendingUp className="h-5 w-5" />}
                />
              ) : (
                <StatCard
                  title="Gross Profit"
                  value="Restricted"
                  subtext="Requires financial permission"
                  tone="purple"
                  icon={<TrendingUp className="h-5 w-5" />}
                />
              )}
              {canViewFinancial ? (
                <StatCard
                  title="Net Profit"
                  value={formatInr(overview.netProfit)}
                  changePct={showComparison ? overview.profitChangePct : null}
                  subtext="After operating expenses"
                  tone="orange"
                  icon={<FileText className="h-5 w-5" />}
                />
              ) : (
                <StatCard
                  title="Net Profit"
                  value="Restricted"
                  subtext="Requires financial permission"
                  tone="orange"
                  icon={<FileText className="h-5 w-5" />}
                />
              )}
              <StatCard
                title="Total Receivables"
                value={formatInr(overview.totalReceivables)}
                subtext="Pending from customers"
                tone="blue"
                icon={<ArrowDownLeft className="h-5 w-5" />}
              />
              <StatCard
                title="Total Payables"
                value={formatInr(overview.totalPayables)}
                subtext="Due to suppliers"
                tone="red"
                icon={<ArrowUpRight className="h-5 w-5" />}
              />
            </div>

            {/* Report Category Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#EAECF0] bg-white p-2 shadow-[0_2px_10px_rgba(23,32,51,0.02)] print:hidden">
              {visibleTabs.map((tab) => {
                const active = activeKey === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setActiveKey(tab.key);
                      void fetchReport({ key: tab.key, page: 1 });
                    }}
                    className={`rounded-xl px-3.5 py-2 text-[12px] font-semibold transition-colors ${
                      active
                        ? "bg-[#172033] text-white"
                        : "text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* GST Disclaimer */}
            {activeKey === "gst_summary" ? (
              <div className="rounded-xl border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-[12px] text-[#B54708]">
                <strong>Note:</strong> This is an internal GST management summary computed from recorded invoices and purchases — not an officially filed GST return.
              </div>
            ) : null}

            {/* Chart Card */}
            <ChartCard
              title={report.title}
              action={
                <CustomBadge tone="blue">
                  {report.totalCount} {report.totalCount === 1 ? "record" : "records"}
                </CustomBadge>
              }
            >
              <p className="mb-2 text-[12px] text-[#667085]">
                {report.description}
              </p>
              <ReportBarChart series={report.chartSeries} />
            </ChartCard>

            {/* Report Table */}
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
              {loading ? (
                <LoadingSkeleton className="h-64" />
              ) : report.rows.length === 0 ? (
                <EmptyState
                  title="No records for this report period"
                  description="Try choosing a broader date range or recording transactions in this module."
                />
              ) : (
                <>
                  <CustomTable headers={report.columns}>
                    {report.rows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-[#F9FAFB]">
                        {row.map((cell, idx) => (
                          <td
                            key={idx}
                            className={`px-4 py-3 text-[13px] ${
                              idx === 0
                                ? "font-medium text-[#172033]"
                                : "text-[#475467]"
                            }`}
                          >
                            {formatCell(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {report.totalsRow.length > 0 ? (
                      <tr className="bg-[#F7F8FA] font-bold">
                        {report.totalsRow.map((cell, idx) => (
                          <td
                            key={`tot-${idx}`}
                            className="px-4 py-3 text-[13px] text-[#172033]"
                          >
                            {formatCell(cell)}
                          </td>
                        ))}
                      </tr>
                    ) : null}
                  </CustomTable>
                  {report.totalCount > 0 ? (
                    <div className="mt-4 print:hidden">
                      <Pagination
                        page={report.page}
                        pageSize={report.pageSize}
                        total={report.totalCount}
                        itemLabel="rows"
                        onPageChange={(nextPage) =>
                          void fetchReport({ page: nextPage })
                        }
                        onPageSizeChange={(nextSize) =>
                          void fetchReport({ page: 1, pageSize: nextSize })
                        }
                      />
                    </div>
                  ) : null}
                </>
              )}
            </div>

            <UniversalReportsHub
              businessName={businessName}
              preset={preset}
              customStart={customStart}
              customEnd={customEnd}
              canViewFinancial={canViewFinancial}
              canExport={canExport}
            />
          </div>
        ) : (
          <ActivityLogClient
            initialSummary={initialAuditSummary}
            initialLogs={initialAuditLogs}
            initialStaffSummary={initialStaffSummary}
            canViewStaff={canViewStaff}
          />
        )}
      </div>
    </PageContainer>
  );
}
