"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderOpen,
  Layers,
  Plus,
  Printer,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { DateRangePreset } from "@/lib/dashboard-service";
import type {
  CustomReportConfig,
  CustomReportModule,
  ReportCategory,
  ReportLibraryMeta,
  UniversalReportResponse,
} from "@/lib/reports-library";
import { downloadReportPdf } from "@/lib/pdf-report";
import { ConfirmDialog, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";

const CATEGORY_CARDS: Array<{ key: ReportCategory; label: string; desc: string }> = [
  { key: "general", label: "General Reports", desc: "Sales, Purchase, Returns, Orders & Expenses" },
  { key: "financial", label: "Financial Reports", desc: "Trial Balance, Balance Sheet, P&L & Day Book" },
  { key: "receivable", label: "Receivable Reports", desc: "Customer Ageing, Pending & Overdue Invoices" },
  { key: "payable", label: "Payable Reports", desc: "Supplier Ageing, Pending Bills & Advances" },
  { key: "item", label: "Item Reports", desc: "Stock Valuation, Movement, Fast/Slow & Profit" },
  { key: "statutory", label: "Statutory Reports", desc: "GSTR-1/3B Support, ITC, Output Tax & HSN" },
];

const MODULE_COLUMNS: Record<CustomReportModule, string[]> = {
  sales: ["date", "number", "party", "subtotal", "discount", "tax", "total", "paid", "pending", "mode", "status"],
  purchase: ["date", "number", "party", "subtotal", "discount", "tax", "total", "paid", "pending", "mode", "status"],
  customers: ["party", "phone", "gstin", "pending", "date"],
  suppliers: ["party", "phone", "gstin", "pending", "date"],
  inventory: ["item", "sku", "category", "unit", "quantity", "rate", "total", "valuation"],
  finance: ["date", "number", "party", "status", "total"],
  payments: ["date", "number", "party", "status", "total"],
  expenses: ["date", "category", "party", "mode", "total"],
  gst: ["date", "number", "party", "tax", "total"],
  quotations: ["date", "number", "party", "subtotal", "discount", "tax", "total", "status"],
  transactions: ["date", "number", "party", "status", "total"],
};

export function UniversalReportsHub({
  businessName,
  preset,
  customStart,
  customEnd,
  canViewFinancial,
  canExport,
}: {
  businessName: string;
  preset: DateRangePreset;
  customStart: string;
  customEnd: string;
  canViewFinancial: boolean;
  canExport: boolean;
}) {
  const { showToast } = useToast();
  const [hubMode, setHubMode] = useState<"library" | "builder">("library");
  const [selectedCategory, setSelectedCategory] = useState<ReportCategory>("general");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState("sales_summary_invoice");
  const [library, setLibrary] = useState<ReportLibraryMeta[]>([]);
  const [report, setReport] = useState<UniversalReportResponse | null>(null);
  const [savedReports, setSavedReports] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);

  // Custom Builder State
  const [builderConfig, setBuilderConfig] = useState<CustomReportConfig>({
    name: "My Custom Sales Report",
    module: "sales",
    reportType: "detailed",
    columns: ["date", "number", "party", "subtotal", "tax", "total", "pending", "status"],
    filters: { startDate: customStart, endDate: customEnd, status: "all", search: "" },
    sortBy: "date",
    sortDir: "desc",
  });
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const loadLibraryReport = useCallback(
    async (key: string, nextPage = 1) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          mode: "library",
          key,
          preset,
          start: customStart,
          end: customEnd,
          page: String(nextPage),
          pageSize: "20",
        });
        const res = await fetch(`/api/reports?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load report");
        setReport(json.universalReport);
        if (json.library) setLibrary(json.library);
        if (json.savedReports) setSavedReports(json.savedReports);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Failed to load report", "error");
      } finally {
        setLoading(false);
      }
    },
    [preset, customStart, customEnd, showToast]
  );

  useEffect(() => {
    if (hubMode === "library") {
      void loadLibraryReport(selectedKey, page);
    }
  }, [hubMode, selectedKey, page, loadLibraryReport]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return library.filter((r) => {
      if (r.financialOnly && !canViewFinancial) return false;
      if (q) {
        return r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q);
      }
      return r.category === selectedCategory;
    });
  }, [library, selectedCategory, searchQuery, canViewFinancial]);

  const runCustomPreview = async (cfg: CustomReportConfig, nextPage = 1) => {
    setLoading(true);
    try {
      const res = await fetch("/api/reports/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", config: cfg, page: nextPage, pageSize: 20 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to run custom report");
      setReport(json.result);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to preview", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCustom = async () => {
    const action = editingReportId ? "update" : "save";
    const res = await fetch("/api/reports/custom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reportId: editingReportId, config: builderConfig }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Failed to save report", "error");
      return;
    }
    setSavedReports(json.items || []);
    showToast(editingReportId ? "Custom report updated." : "Custom report saved.", "success");
  };

  const handleExportXlsx = async () => {
    if (hubMode === "library" && report) {
      window.open(
        `/api/reports/export?key=${encodeURIComponent(report.key)}&format=xlsx&preset=${encodeURIComponent(
          preset
        )}&start=${encodeURIComponent(customStart)}&end=${encodeURIComponent(customEnd)}`,
        "_blank"
      );
      return;
    }
    const res = await fetch("/api/reports/custom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "export_xlsx", config: builderConfig }),
    });
    if (!res.ok) {
      showToast("Failed to export XLSX", "error");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(builderConfig.name || "CustomReport").replace(/\s+/g, "-")}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (!report) return;
    const csvLines = [
      report.columns.map((c) => `"${c.label}"`).join(","),
      ...report.rows.map((r) =>
        report.columns.map((c) => `"${String(r[c.key] ?? "").replace(/"/g, '""')}"`).join(",")
      ),
    ];
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.key}-${report.bounds.start}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleIsolatedPrint = () => {
    if (!report) return;
    const printWin = window.open("", "_blank", "width=1024,height=768");
    if (!printWin) {
      window.print();
      return;
    }
    const headersHtml = report.columns
      .map((c) => `<th style="text-align:${c.align || "left"};padding:8px;border-bottom:2px solid #172033;background:#172033;color:#fff;font-size:11px;">${c.label}</th>`)
      .join("");
    const rowsHtml = report.rows
      .map(
        (r) =>
          `<tr>${report.columns
            .map((c) => {
              const v = r[c.key];
              const disp =
                c.isCurrency && typeof v === "number"
                  ? `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : String(v ?? "");
              return `<td style="text-align:${c.align || "left"};padding:7px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">${disp}</td>`;
            })
            .join("")}</tr>`
      )
      .join("");

    printWin.document.write(`<!doctype html><html><head><title>${report.title}</title></head><body style="font-family:system-ui,sans-serif;padding:24px;color:#172033;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #172033;padding-bottom:12px;margin-bottom:16px;">
        <div><h2 style="margin:0;">${businessName}</h2><p style="margin:4px 0 0;font-size:12px;color:#475467;">${report.title}</p></div>
        <div style="text-align:right;font-size:11px;color:#475467;"><div>Period: ${report.bounds.start} to ${report.bounds.end}</div><div>Generated: ${new Date().toLocaleString("en-IN")}</div></div>
      </div>
      <table style="width:100%;border-collapse:collapse;"><thead><tr>${headersHtml}</tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){window.print();window.close();}</script>
    </body></html>`);
    printWin.document.close();
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHubMode("library")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              hubMode === "library"
                ? "bg-[#172033] text-white"
                : "bg-[#F7F8FA] text-[#475467] hover:bg-slate-200/70"
            }`}
          >
            <Layers className="h-3.5 w-3.5" /> Default Report Library (50+)
          </button>
          <button
            type="button"
            onClick={() => setHubMode("builder")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              hubMode === "builder"
                ? "bg-indigo-600 text-white"
                : "bg-[#F7F8FA] text-[#475467] hover:bg-slate-200/70"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> Universal Custom Report Builder
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && report && (
            <>
              <CustomButton size="sm" variant="secondary" onClick={handleIsolatedPrint}>
                <Printer className="h-3.5 w-3.5" /> Print Report
              </CustomButton>
              <CustomButton size="sm" variant="secondary" onClick={() => downloadReportPdf(businessName, report)}>
                <FileText className="h-3.5 w-3.5" /> Download PDF
              </CustomButton>
              <CustomButton size="sm" variant="secondary" onClick={() => void handleExportXlsx()}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel (.xlsx)
              </CustomButton>
              <CustomButton size="sm" variant="secondary" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" /> CSV
              </CustomButton>
            </>
          )}
        </div>
      </div>

      {hubMode === "library" ? (
        <div className="space-y-4">
          {/* 6 Category Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {CATEGORY_CARDS.filter((c) => c.key !== "financial" || canViewFinancial).map((c) => {
              const active = selectedCategory === c.key && !searchQuery.trim();
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory(c.key);
                  }}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    active
                      ? "border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/15"
                      : "border-[#EAECF0] bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="text-xs font-bold text-[#172033]">{c.label}</div>
                  <div className="mt-0.5 text-[11px] text-[#667085] leading-snug">{c.desc}</div>
                </button>
              );
            })}
          </div>

          {/* Search + Report Selector Pills */}
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search all 50+ reports (e.g. Ageing, HSN, Trial Balance)..."
                  className="h-9 w-full rounded-xl border border-[#EAECF0] pl-8 pr-3 text-xs"
                />
              </div>
              <span className="text-[11px] text-[#667085]">
                Showing {filteredReports.length} report(s)
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filteredReports.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setSelectedKey(r.key);
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    selectedKey === r.key
                      ? "border-[#172033] bg-[#172033] text-white"
                      : "border-[#EAECF0] bg-[#F7F8FA]/60 text-[#172033] hover:bg-slate-100"
                  }`}
                >
                  <div className="text-xs font-semibold">{r.title}</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      selectedKey === r.key ? "text-slate-300" : "text-[#667085]"
                    }`}
                  >
                    {r.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* CUSTOM REPORT BUILDER */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-3 rounded-2xl border border-[#EAECF0] bg-white p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#667085] flex items-center gap-1.5">
                <FolderOpen className="h-3.5 w-3.5" /> Saved Custom Reports ({savedReports.length})
              </h4>
              <button
                type="button"
                onClick={() => {
                  setEditingReportId(null);
                  setBuilderConfig({
                    name: "New Custom Report",
                    module: "sales",
                    reportType: "detailed",
                    columns: MODULE_COLUMNS.sales,
                    filters: { startDate: customStart, endDate: customEnd, status: "all", search: "" },
                    sortBy: "date",
                    sortDir: "desc",
                  });
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                <Plus className="h-3 w-3" /> New
              </button>
            </div>
            {savedReports.length === 0 ? (
              <p className="text-xs text-[#667085]">No saved custom reports yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {savedReports.map((sr) => (
                  <div
                    key={String(sr.id)}
                    className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-2.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const cfg: CustomReportConfig = {
                          id: String(sr.id),
                          name: String(sr.name),
                          module: String(sr.module) as CustomReportModule,
                          reportType: String(sr.report_type || "summary"),
                          columns: JSON.parse(String(sr.columns_json || "[]")),
                          filters: JSON.parse(String(sr.filters_json || "{}")),
                          sortBy: sr.sort_by ? String(sr.sort_by) : undefined,
                          sortDir: (sr.sort_dir === "asc" ? "asc" : "desc"),
                        };
                        setEditingReportId(String(sr.id));
                        setBuilderConfig(cfg);
                        void runCustomPreview(cfg);
                      }}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="font-semibold text-[#172033] truncate">{String(sr.name)}</div>
                      <div className="text-[11px] text-[#667085] uppercase">{String(sr.module)}</div>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Duplicate"
                        onClick={async () => {
                          const r = await fetch("/api/reports/custom", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "duplicate", reportId: sr.id }),
                          });
                          if (r.ok) {
                            setSavedReports((await r.json()).items || []);
                            showToast("Report duplicated.", "success");
                          }
                        }}
                        className="p-1 text-slate-400 hover:text-indigo-600"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => setDeleteTargetId(String(sr.id))}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-[#EAECF0] bg-white p-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Report Name</label>
                <input
                  type="text"
                  value={builderConfig.name || ""}
                  onChange={(e) => setBuilderConfig({ ...builderConfig, name: e.target.value })}
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Step 1: Module</label>
                <select
                  value={builderConfig.module}
                  onChange={(e) => {
                    const mod = e.target.value as CustomReportModule;
                    setBuilderConfig({
                      ...builderConfig,
                      module: mod,
                      columns: MODULE_COLUMNS[mod] || [],
                    });
                  }}
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-xs bg-white"
                >
                  {(Object.keys(MODULE_COLUMNS) as CustomReportModule[]).map((m) => (
                    <option key={m} value={m}>
                      {m.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Step 2: Report Type</label>
                <select
                  value={builderConfig.reportType || "summary"}
                  onChange={(e) => setBuilderConfig({ ...builderConfig, reportType: e.target.value })}
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-xs bg-white"
                >
                  <option value="summary">Summary</option>
                  <option value="detailed">Detailed</option>
                  <option value="transaction_wise">Transaction Wise</option>
                  <option value="party_wise">Party Wise</option>
                  <option value="item_wise">Item Wise</option>
                  <option value="outstanding">Outstanding</option>
                  <option value="profitability">Profitability</option>
                </select>
              </div>
            </div>

            {/* Step 3: Columns */}
            <div>
              <label className="block text-[11px] font-semibold text-[#667085] mb-1.5">
                Step 3: Select Dynamic Columns
              </label>
              <div className="flex flex-wrap gap-2">
                {(MODULE_COLUMNS[builderConfig.module] || []).map((col) => {
                  const checked = builderConfig.columns.includes(col);
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => {
                        const next = checked
                          ? builderConfig.columns.filter((c) => c !== col)
                          : [...builderConfig.columns, col];
                        setBuilderConfig({ ...builderConfig, columns: next });
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        checked
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-[#EAECF0] bg-white text-[#667085]"
                      }`}
                    >
                      {col}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 4 & 5: Filters & Sorting */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">From</label>
                <input
                  type="date"
                  value={builderConfig.filters.startDate || customStart}
                  onChange={(e) =>
                    setBuilderConfig({
                      ...builderConfig,
                      filters: { ...builderConfig.filters, startDate: e.target.value },
                    })
                  }
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">To</label>
                <input
                  type="date"
                  value={builderConfig.filters.endDate || customEnd}
                  onChange={(e) =>
                    setBuilderConfig({
                      ...builderConfig,
                      filters: { ...builderConfig.filters, endDate: e.target.value },
                    })
                  }
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Search Filter</label>
                <input
                  type="text"
                  value={builderConfig.filters.search || ""}
                  onChange={(e) =>
                    setBuilderConfig({
                      ...builderConfig,
                      filters: { ...builderConfig.filters, search: e.target.value },
                    })
                  }
                  placeholder="Party, #, item..."
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Sort Order</label>
                <select
                  value={builderConfig.sortDir || "desc"}
                  onChange={(e) =>
                    setBuilderConfig({ ...builderConfig, sortDir: e.target.value as "asc" | "desc" })
                  }
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-2.5 text-xs bg-white"
                >
                  <option value="desc">Descending</option>
                  <option value="asc">Ascending</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <CustomButton size="sm" onClick={() => void runCustomPreview(builderConfig)}>
                <Filter className="h-3.5 w-3.5" /> Preview Report
              </CustomButton>
              <CustomButton size="sm" variant="secondary" onClick={() => void handleSaveCustom()}>
                <Save className="h-3.5 w-3.5" /> {editingReportId ? "Update Saved" : "Save Custom Report"}
              </CustomButton>
            </div>
          </div>
        </div>
      )}

      {/* Report Output Preview */}
      {report && (
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EAECF0] pb-3">
            <div>
              <h3 className="text-base font-bold text-[#172033]">{report.title}</h3>
              <p className="text-xs text-[#667085]">
                {report.bounds.label} ({report.bounds.start} to {report.bounds.end}) • {report.totalCount} record(s)
              </p>
              {report.disclaimer && (
                <p className="mt-1 text-[11px] font-medium text-amber-700 bg-amber-50 rounded px-2 py-0.5 inline-block">
                  {report.disclaimer}
                </p>
              )}
            </div>
            {report.summaryCards.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {report.summaryCards.map((c, i) => (
                  <div key={i} className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 py-1.5">
                    <div className="text-[10px] font-semibold uppercase text-[#667085]">{c.label}</div>
                    <div className="text-xs font-bold text-[#172033]">{c.value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-[#667085]">Generating report...</div>
          ) : report.rows.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#667085]">
              No records found for the selected period &amp; filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#EAECF0] bg-[#F7F8FA] text-[#667085]">
                    {report.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`px-3 py-2.5 font-semibold ${
                          col.align === "right" ? "text-right" : "text-left"
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {report.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {report.columns.map((col) => {
                        const val = row[col.key];
                        const formatted =
                          col.isCurrency && typeof val === "number"
                            ? `₹${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : String(val ?? "");
                        return (
                          <td
                            key={col.key}
                            className={`px-3 py-2 text-[#172033] ${
                              col.align === "right" ? "text-right font-mono" : "text-left"
                            }`}
                          >
                            {formatted}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                {report.totalsRow && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-[#172033]">
                      {report.columns.map((col) => {
                        const val = report.totalsRow?.[col.key];
                        const formatted =
                          col.isCurrency && typeof val === "number"
                            ? `₹${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : String(val ?? "");
                        return (
                          <td
                            key={col.key}
                            className={`px-3 py-2 ${col.align === "right" ? "text-right font-mono" : "text-left"}`}
                          >
                            {formatted}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete Saved Custom Report?"
        message="This will permanently remove the saved report configuration for this business."
        confirmLabel="Delete Report"
        danger
        onClose={() => setDeleteTargetId(null)}
        onConfirm={async () => {
          if (!deleteTargetId) return;
          const r = await fetch("/api/reports/custom", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", reportId: deleteTargetId }),
          });
          if (r.ok) {
            setSavedReports((await r.json()).items || []);
            showToast("Saved report deleted.", "success");
          }
          setDeleteTargetId(null);
        }}
      />
    </div>
  );
}
