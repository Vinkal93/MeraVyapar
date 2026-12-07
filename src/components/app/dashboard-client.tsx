"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Clock,
  Landmark,
  Package,
  PieChart,
  Plus,
  Receipt,
  Scale,
  ShoppingBag,
  ShoppingCart,
  Tag,
  TrendingUp,
  Truck,
  UserPlus,
  Zap,
} from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import type {
  ActivityRecord,
  CalendarEventItem,
  DashboardKpiKey,
  DashboardSummaryResult,
  DateRangePreset,
  KpiDrilldownResult,
  SalesChartPoint,
  TopProductItem,
} from "@/lib/dashboard-service";
import type { PaymentFollowUpsResult } from "@/lib/follow-ups-service";
import { TransactionDetailsModal } from "@/components/transactions/transaction-details-modal";
import { hasPermission } from "@/lib/permissions";
import { CustomDropdown, type DropdownOption } from "@/components/ui/custom-dropdown";
import { CustomModal } from "@/components/ui/custom-modal";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageContainer,
} from "@/components/ui/primitives";
import { ChartCard, StatCard } from "@/components/ui/stat-card";
import { BusinessCalendar } from "./business-calendar";
import { useLiveSync } from "./live-sync-provider";
import { QuickActionModals, type QuickActionType } from "./quick-action-modals";
import { SalesOverviewChart } from "./sales-overview-chart";
import {
  computeLiveAccountsDashboard,
  computeLiveDashboardSummary,
  computeLiveRecentActivity,
  computeLiveSalesChart,
} from "@/lib/live-calc";

interface DashboardPayload {
  topMetrics: DashboardSummaryResult;
  salesOverview: { points: SalesChartPoint[] };
  topProducts: TopProductItem[];
  businessSummary: DashboardSummaryResult;
  recentActivity: ActivityRecord[];
  calendarEvents: CalendarEventItem[];
  duesSnapshot?: PaymentFollowUpsResult["cards"];
}

const SUMMARY_PERIOD_OPTIONS: DropdownOption<DateRangePreset>[] = [
  { value: "today", label: "Today" },
  { value: "thisWeek", label: "This Week" },
  { value: "thisMonth", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
  { value: "thisYear", label: "This Year" },
  { value: "thisFinancialYear", label: "This Financial Year" },
];

export function DashboardClient({
  session,
  initialData,
}: {
  session: SessionContext;
  initialData: DashboardPayload;
}) {
  const router = useRouter();
  const { syncData, triggerSync } = useLiveSync();
  const [data, setData] = useState<DashboardPayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [chartRange, setChartRange] = useState<DateRangePreset>("last7days");
  const [summaryRange, setSummaryRange] = useState<DateRangePreset>("thisMonth");
  const [customStart, setCustomStart] = useState(() =>
    new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  // Instant realtime client-side recalculation from synced transactions & stock
  useEffect(() => {
    if (!syncData || syncData.businessId !== session.activeBusiness.id) return;
    setData((prev) => ({
      ...prev,
      topMetrics: computeLiveDashboardSummary(syncData, chartRange, customStart, customEnd),
      salesOverview: {
        points: computeLiveSalesChart(syncData, chartRange, customStart, customEnd),
      },
      businessSummary: computeLiveDashboardSummary(syncData, summaryRange, customStart, customEnd),
      recentActivity: computeLiveRecentActivity(syncData),
    }));
  }, [syncData, chartRange, summaryRange, customStart, customEnd]);

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [activeModal, setActiveModal] = useState<QuickActionType>(null);
  const [assetsModalOpen, setAssetsModalOpen] = useState(false);
  const [dayBookOpen, setDayBookOpen] = useState(false);
  const [balanceSheetOpen, setBalanceSheetOpen] = useState(false);
  const [dayBookDate, setDayBookDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dayBookAllDates, setDayBookAllDates] = useState(false);

  const firstName = session.user.name.split(" ")[0] || session.user.name;
  const role = session.activeBusiness.role;

  const refreshDashboard = useCallback(
    async (
      nextChartRange = chartRange,
      nextSummaryRange = summaryRange,
      nextCalYear = calYear,
      nextCalMonth = calMonth,
      nextStart = customStart,
      nextEnd = customEnd
    ) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          chartRange: nextChartRange,
          summaryRange: nextSummaryRange,
          calYear: String(nextCalYear),
          calMonth: String(nextCalMonth),
          startDate: nextStart,
          endDate: nextEnd,
        });
        const res = await fetch(`/api/dashboard?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load dashboard metrics.");
        const json = (await res.json()) as DashboardPayload;
        setData(json);
        void triggerSync();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load data.");
      } finally {
        setLoading(false);
      }
    },
    [chartRange, summaryRange, calYear, calMonth, customStart, customEnd, triggerSync]
  );

  const [kpiDrilldown, setKpiDrilldown] = useState<KpiDrilldownResult | null>(null);
  const [kpiLoading, setKpiLoading] = useState(false);
  const [txDetailTarget, setTxDetailTarget] = useState<{ id: string; category: string } | null>(
    null
  );

  const openKpiDrilldown = useCallback(
    async (kpiKey: DashboardKpiKey) => {
      setKpiLoading(true);
      try {
        const params = new URLSearchParams({
          kpi: kpiKey,
          chartRange,
          startDate: customStart,
          endDate: customEnd,
        });
        const res = await fetch(`/api/dashboard?${params.toString()}`, { cache: "no-store" });
        const raw = await res.text();
        let json: { drilldown?: KpiDrilldownResult; error?: string } = {};
        if (raw) {
          try {
            json = JSON.parse(raw) as { drilldown?: KpiDrilldownResult; error?: string };
          } catch {
            throw new Error("Invalid response from dashboard API.");
          }
        }
        if (!res.ok) {
          throw new Error(json.error || `Failed to load KPI breakdown (${res.status}).`);
        }
        if (json.drilldown) {
          setKpiDrilldown(json.drilldown);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load KPI breakdown.");
      } finally {
        setKpiLoading(false);
      }
    },
    [chartRange, customStart, customEnd]
  );

  // Keyboard shortcuts F2 (New Sale) & F3 (New Purchase) when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "F2" && hasPermission(role, "sales:create")) {
        e.preventDefault();
        setActiveModal("sale");
      } else if (e.key === "F3" && hasPermission(role, "purchase:create")) {
        e.preventDefault();
        setActiveModal("purchase");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [role]);

  const topMax = Math.max(1, ...data.topProducts.map((p) => p.totalSales));

  const liveAccounts = useMemo(
    () => (syncData ? computeLiveAccountsDashboard(syncData) : null),
    [syncData]
  );

  const assetItems = useMemo(() => {
    const products = syncData?.products ?? [];
    return products
      .map((p) => {
        const qty = Math.max(0, Number(p.stock_qty || 0));
        const unitPrice = Math.max(0, Number(p.cost_price || p.sale_price || 0));
        const totalValue = Math.round(qty * unitPrice * 100) / 100;
        return {
          id: p.id,
          name: p.name,
          unit: p.unit || "pcs",
          qty,
          unitPrice,
          salePrice: Number(p.sale_price || 0),
          totalValue,
        };
      })
      .sort((a, b) => b.totalValue - a.totalValue);
  }, [syncData?.products]);

  const stockAssetValue = useMemo(
    () =>
      Math.round(
        (assetItems.length > 0
          ? assetItems.reduce((s, i) => s + i.totalValue, 0)
          : data.topMetrics.totalStockValue ?? 0) * 100
      ) / 100,
    [assetItems, data.topMetrics.totalStockValue]
  );

  const cashBalance = liveAccounts?.kpis.totalCashBalance ?? 0;
  const bankBalance = liveAccounts?.kpis.totalBankBalance ?? 0;
  const receivables = liveAccounts?.kpis.totalReceivables ?? 0;
  const payables = liveAccounts?.kpis.totalPayables ?? 0;
  const customerAdvances = liveAccounts?.kpis.totalCustomerAdvances ?? 0;
  const totalAssetsValue = Math.round((stockAssetValue + cashBalance + bankBalance + receivables) * 100) / 100;

  const dayBookEntries = useMemo(() => {
    const txs = syncData?.transactions ?? [];
    return dayBookAllDates ? txs : txs.filter((t) => t.date === dayBookDate);
  }, [syncData?.transactions, dayBookAllDates, dayBookDate]);

  const dayBookTotals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of dayBookEntries) {
      if (t.category === "sale" || t.category === "customer_payment" || t.type === "receipt") {
        inflow += Number(t.amount || 0);
      } else {
        outflow += Number(t.amount || 0);
      }
    }
    return {
      inflow: Math.round(inflow * 100) / 100,
      outflow: Math.round(outflow * 100) / 100,
      net: Math.round((inflow - outflow) * 100) / 100,
    };
  }, [dayBookEntries]);

  return (
    <PageContainer>
      {/* Welcome Section + Day Book & Balance Sheet Buttons */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF7ED] text-xl shadow-2xs"
            aria-hidden="true"
          >
            👋
          </span>
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#172033]">
              Welcome back, {firstName}!
            </h1>
            <p className="text-[13px] text-[#667085]">
              Here&apos;s your business overview for today •{" "}
              <span className="font-medium text-[#172033]">
                {session.activeBusiness.name}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CustomButton
            variant="secondary"
            size="sm"
            onClick={() => setDayBookOpen(true)}
          >
            <BookOpen className="h-4 w-4 text-[#3478F6]" />
            Day Book
          </CustomButton>
          <CustomButton
            variant="secondary"
            size="sm"
            onClick={() => setBalanceSheetOpen(true)}
          >
            <Scale className="h-4 w-4 text-[#8B5CF6]" />
            Balance Sheet
          </CustomButton>
        </div>
      </div>

      {error && (
        <div className="mb-5">
          <ErrorState message={error} onRetry={() => refreshDashboard()} />
        </div>
      )}

      {/* Top 4 Pastel Metric Cards */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <LoadingSkeleton />
          <LoadingSkeleton />
          <LoadingSkeleton />
          <LoadingSkeleton />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Section A: Business Performance */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#475467]">
                Section A — Business Performance ({data.topMetrics.bounds.label})
              </h2>
              <span className="text-[11px] text-[#667085]">Click any card for calculation &amp; bills</span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard
                title="Total Sales"
                value={`₹${data.topMetrics.totalSales.toLocaleString("en-IN")}`}
                changePct={data.topMetrics.salesChangePct}
                tone="blue"
                icon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />}
                sparkline={data.topMetrics.salesSparkline}
                onClick={() => openKpiDrilldown("totalSales")}
                details={{
                  rows: [
                    { label: "Total Sales (Current)", value: `₹${data.topMetrics.totalSales.toLocaleString("en-IN")}`, note: `${data.topMetrics.totalBills} confirmed bill(s)` },
                    ...(data.topMetrics.breakdowns?.sales || []),
                  ],
                }}
              />
              <StatCard
                title="Cost of Goods Sold (COGS)"
                value={`₹${Math.round(data.topMetrics.totalCogs ?? 0).toLocaleString("en-IN")}`}
                subtext="Purchase cost of sold items"
                tone="orange"
                icon={<Package className="h-5 w-5" aria-hidden="true" />}
                onClick={() => openKpiDrilldown("totalCogs")}
              />
              <StatCard
                title="Gross Profit"
                value={`₹${Math.round(data.topMetrics.grossProfit ?? 0).toLocaleString("en-IN")}`}
                subtext="Sales Revenue − COGS"
                tone="green"
                icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
                onClick={() => openKpiDrilldown("grossProfit")}
              />
              <StatCard
                title="Operating Expenses"
                value={`₹${Math.round(data.topMetrics.totalExpenses ?? 0).toLocaleString("en-IN")}`}
                subtext="Rent, salary, utilities & shop expenses"
                tone="red"
                icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
                onClick={() => openKpiDrilldown("operatingExpenses")}
              />
              <StatCard
                title={
                  data.topMetrics.profitProvisional
                    ? "Net Profit (Provisional)"
                    : "Net Profit"
                }
                value={`₹${data.topMetrics.netProfit.toLocaleString("en-IN")}`}
                changePct={data.topMetrics.profitChangePct}
                tone="purple"
                icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
                sparkline={data.topMetrics.profitSparkline}
                onClick={() => openKpiDrilldown("netProfit")}
                details={{
                  rows: [
                    { label: "Ex-Tax Sales (Net)", value: `₹${Math.round(data.topMetrics.exTaxSales ?? 0).toLocaleString("en-IN")}` },
                    { label: "Cost of Goods Sold (COGS)", value: `- ₹${Math.round(data.topMetrics.totalCogs ?? 0).toLocaleString("en-IN")}` },
                    { label: "Operating Expenses", value: `- ₹${Math.round(data.topMetrics.totalExpenses ?? 0).toLocaleString("en-IN")}` },
                    { label: "Net Profit", value: `₹${data.topMetrics.netProfit.toLocaleString("en-IN")}` },
                  ],
                }}
              />
              <StatCard
                title="Total Purchases"
                value={`₹${data.topMetrics.totalPurchase.toLocaleString("en-IN")}`}
                changePct={data.topMetrics.purchaseChangePct}
                tone="blue"
                icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
                sparkline={data.topMetrics.purchaseSparkline}
                onClick={() => openKpiDrilldown("totalPurchase")}
                details={{
                  rows: [
                    { label: "Total Purchases", value: `₹${data.topMetrics.totalPurchase.toLocaleString("en-IN")}` },
                    ...(data.topMetrics.breakdowns?.purchases || []),
                  ],
                }}
              />
            </div>
          </div>

          {/* Section B: Money Position */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#475467]">
                Section B — Money Position (Live Balances)
              </h2>
              <span className="text-[11px] text-[#667085]">Cash, Bank, Dues &amp; Assets</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
              {(
                [
                  { key: "cashInHand", label: "Cash in Hand", val: data.topMetrics.cashInHand ?? cashBalance },
                  { key: "bankBalance", label: "Bank Balance", val: data.topMetrics.bankBalance ?? bankBalance },
                  { key: "accountsReceivable", label: "Customer Receivables", val: data.topMetrics.accountsReceivable ?? receivables },
                  { key: "accountsPayable", label: "Supplier Payables", val: data.topMetrics.accountsPayable ?? payables },
                  { key: "inventoryValuation", label: "Total Stock Investment", val: data.topMetrics.totalStockInvestment ?? data.topMetrics.inventoryValuation ?? stockAssetValue },
                  { key: "totalAssets", label: "Total Assets", val: data.topMetrics.totalAssets ?? totalAssetsValue },
                  { key: "totalLiabilities", label: "Total Liabilities", val: data.topMetrics.totalLiabilities ?? 0 },
                ] as Array<{ key: DashboardKpiKey; label: string; val: number }>
              ).map((kpi) => (
                <button
                  key={kpi.key}
                  type="button"
                  onClick={() => openKpiDrilldown(kpi.key)}
                  className="group rounded-xl border border-[#EAECF0] bg-white px-3.5 py-2.5 text-left shadow-xs transition-all hover:border-indigo-300 hover:shadow-sm cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#667085] group-hover:text-indigo-700">
                      {kpi.label}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-indigo-500" />
                  </div>
                  <div className="mt-1 text-base font-bold text-[#172033]">
                    ₹{Math.round(kpi.val).toLocaleString("en-IN")}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Section C: Inventory Performance */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#475467]">
                Section C — Inventory Performance
              </h2>
              <Link href="/inventory" className="text-[11px] font-semibold text-[#3478F6] hover:underline">
                Open Inventory →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <button
                type="button"
                onClick={() => openKpiDrilldown("inventoryValuation")}
                className="group rounded-xl border border-[#EAECF0] bg-white px-3.5 py-2.5 text-left shadow-xs transition-all hover:border-indigo-300 hover:shadow-sm cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#667085] group-hover:text-indigo-700">
                    Current Stock Cost Value
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-indigo-500" />
                </div>
                <div className="mt-1 text-base font-bold text-[#172033]">
                  ₹{Math.round(data.topMetrics.inventoryValuation ?? stockAssetValue).toLocaleString("en-IN")}
                </div>
              </button>

              <button
                type="button"
                onClick={() => openKpiDrilldown("expectedSalesValue")}
                className="group rounded-xl border border-[#EAECF0] bg-white px-3.5 py-2.5 text-left shadow-xs transition-all hover:border-indigo-300 hover:shadow-sm cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#667085] group-hover:text-indigo-700">
                    Expected Sales Value
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-indigo-500" />
                </div>
                <div className="mt-1 text-base font-bold text-[#172033]">
                  ₹{Math.round(data.topMetrics.expectedSalesValue ?? 0).toLocaleString("en-IN")}
                </div>
              </button>

              <button
                type="button"
                onClick={() => openKpiDrilldown("expectedStockProfit")}
                className="group rounded-xl border border-[#EAECF0] bg-white px-3.5 py-2.5 text-left shadow-xs transition-all hover:border-emerald-300 hover:shadow-sm cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#667085] group-hover:text-emerald-700">
                    Expected Stock Profit
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-emerald-500" />
                </div>
                <div className="mt-1 text-base font-bold text-[#10B981]">
                  ₹{Math.round(data.topMetrics.expectedStockProfit ?? 0).toLocaleString("en-IN")}
                </div>
              </button>

              <Link
                href="/inventory?status=low_stock"
                className="group rounded-xl border border-[#EAECF0] bg-white px-3.5 py-2.5 text-left shadow-xs transition-all hover:border-amber-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#667085] group-hover:text-amber-700">
                    Low Stock Items
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-amber-500" />
                </div>
                <div className="mt-1 text-base font-bold text-[#D97706]">
                  {data.topMetrics.lowStockCount ?? 0}
                </div>
              </Link>

              <Link
                href="/inventory?status=out_of_stock"
                className="group rounded-xl border border-[#EAECF0] bg-white px-3.5 py-2.5 text-left shadow-xs transition-all hover:border-rose-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#667085] group-hover:text-rose-700">
                    Out of Stock Items
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-rose-500" />
                </div>
                <div className="mt-1 text-base font-bold text-[#EF4444]">
                  {data.topMetrics.outOfStockCount ?? 0}
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Middle Row: Sales Overview (6) + Quick Actions (3) + Calendar (3) */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <SalesOverviewChart
            points={data.salesOverview.points}
            preset={chartRange}
            onPresetChange={(p) => {
              setChartRange(p);
              refreshDashboard(p, summaryRange, calYear, calMonth);
            }}
            customStart={customStart}
            customEnd={customEnd}
            onCustomRangeChange={(s, e) => {
              setCustomStart(s);
              setCustomEnd(e);
              if (s && e) {
                refreshDashboard("custom", summaryRange, calYear, calMonth, s, e);
              }
            }}
          />
        </div>

        {/* Quick Actions */}
        <div className="lg:col-span-3">
          <ChartCard
            title="Quick Actions"
            icon={<Zap className="h-4 w-4 text-[#172033]" aria-hidden="true" />}
            className="h-full"
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5">
              {hasPermission(role, "sales:create") && (
                <button
                  type="button"
                  onClick={() => setActiveModal("sale")}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#E3EEFF] bg-[#EFF6FF]/65 p-3 text-center transition-colors hover:bg-[#EFF6FF] cursor-pointer"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCEAFE] text-[#3478F6]">
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold text-[#172033]">
                    New Sale (F2)
                  </span>
                </button>
              )}

              {hasPermission(role, "purchase:create") && (
                <button
                  type="button"
                  onClick={() => setActiveModal("purchase")}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#DCFCE7] bg-[#ECFDF5]/65 p-3 text-center transition-colors hover:bg-[#ECFDF5] cursor-pointer"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#10B981]">
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold text-[#172033]">
                    New Purchase (F3)
                  </span>
                </button>
              )}

              {hasPermission(role, "inventory:manage") && (
                <button
                  type="button"
                  onClick={() => setActiveModal("product")}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#EDE9FE] bg-[#F5F0FF]/65 p-3 text-center transition-colors hover:bg-[#F5F0FF] cursor-pointer"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#8B5CF6]">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold text-[#172033]">
                    Add Product
                  </span>
                </button>
              )}

              {hasPermission(role, "customers:manage") && (
                <button
                  type="button"
                  onClick={() => setActiveModal("customer")}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#FFEDD5] bg-[#FFF7ED]/65 p-3 text-center transition-colors hover:bg-[#FFF7ED] cursor-pointer"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFEDD5] text-[#F59E0B]">
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold text-[#172033]">
                    Add Customer
                  </span>
                </button>
              )}

              {hasPermission(role, "suppliers:manage") && (
                <button
                  type="button"
                  onClick={() => setActiveModal("supplier")}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#E3EEFF] bg-[#EFF6FF]/65 p-3 text-center transition-colors hover:bg-[#EFF6FF] cursor-pointer"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCEAFE] text-[#3478F6]">
                    <Truck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold text-[#172033]">
                    Add Supplier
                  </span>
                </button>
              )}

              {hasPermission(role, "reports:view") && (
                <button
                  type="button"
                  onClick={() => router.push("/reports")}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#DCFCE7] bg-[#ECFDF5]/65 p-3 text-center transition-colors hover:bg-[#ECFDF5] cursor-pointer"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#10B981]">
                    <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold text-[#172033]">
                    View Reports
                  </span>
                </button>
              )}
            </div>
          </ChartCard>
        </div>

        {/* Business Calendar */}
        <div className="lg:col-span-3">
          <BusinessCalendar
            year={calYear}
            month={calMonth}
            events={data.calendarEvents}
            onMonthChange={(y, m) => {
              setCalYear(y);
              setCalMonth(m);
              refreshDashboard(chartRange, summaryRange, y, m);
            }}
          />
        </div>
      </div>

      {/* Bottom Row: Top Selling Products (4) + Business Summary (4) + Recent Activity (4) */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Top Selling Products */}
        <div className="lg:col-span-4">
          <ChartCard
            title="Top Selling Products"
            icon={<Tag className="h-4 w-4 text-[#172033]" aria-hidden="true" />}
            action={
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3478F6] hover:underline"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
            className="h-full"
          >
            {data.topProducts.length === 0 ? (
              <EmptyState
                title="No product sales yet"
                description="Top selling products will appear here once sales are recorded."
              />
            ) : (
              <div className="space-y-3.5">
                {data.topProducts.map((item, idx) => {
                  const pct = Math.max(8, Math.round((item.totalSales / topMax) * 100));
                  const barColors = [
                    "bg-[#3478F6]",
                    "bg-[#60A5FA]",
                    "bg-[#8B5CF6]",
                    "bg-[#10B981]",
                    "bg-[#F59E0B]",
                  ];
                  return (
                    <div key={`${item.productName}-${idx}`} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-4 text-[11px] font-semibold text-[#98A2B3]">
                            {idx + 1}
                          </span>
                          <span className="truncate font-semibold text-[#172033]">
                            {item.productName}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-bold text-[#172033]">
                            ₹{item.totalSales.toLocaleString("en-IN")}
                          </span>
                          <span className="w-14 text-right text-[11px] text-[#667085]">
                            {item.totalQty} {item.unit}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F2F4F7]">
                        <div
                          className={`h-full rounded-full ${barColors[idx % barColors.length]}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ChartCard>
        </div>

        {/* Business Summary */}
        <div className="lg:col-span-4">
          <ChartCard
            title="Business Summary"
            icon={<PieChart className="h-4 w-4 text-[#172033]" aria-hidden="true" />}
            action={
              <CustomDropdown
                options={SUMMARY_PERIOD_OPTIONS}
                value={summaryRange}
                onChange={(p) => {
                  setSummaryRange(p);
                  refreshDashboard(chartRange, p, calYear, calMonth);
                }}
                ariaLabel="Business summary period"
              />
            }
            className="h-full"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <StatCard
                compact
                title="Total Sales"
                value={`₹${data.businessSummary.totalSales.toLocaleString("en-IN")}`}
                changePct={data.businessSummary.salesChangePct}
                tone="blue"
                icon={<ShoppingCart className="h-4 w-4" aria-hidden="true" />}
              />
              <StatCard
                compact
                title="Total Purchase"
                value={`₹${data.businessSummary.totalPurchase.toLocaleString("en-IN")}`}
                changePct={data.businessSummary.purchaseChangePct}
                tone="green"
                icon={<ShoppingBag className="h-4 w-4" aria-hidden="true" />}
              />
              <StatCard
                compact
                title="Profit"
                value={`₹${data.businessSummary.netProfit.toLocaleString("en-IN")}`}
                changePct={data.businessSummary.profitChangePct}
                tone="purple"
                icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
              />
              <StatCard
                compact
                title="Total Bills"
                value={String(data.businessSummary.totalBills)}
                subtext="Confirmed"
                tone="orange"
                icon={<Receipt className="h-4 w-4" aria-hidden="true" />}
              />
            </div>
          </ChartCard>
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-4">
          <ChartCard
            title="Recent Activity"
            icon={<Clock className="h-4 w-4 text-[#172033]" aria-hidden="true" />}
            action={
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3478F6] hover:underline"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
            className="h-full"
          >
            {data.recentActivity.length === 0 ? (
              <EmptyState
                title="No recent activity"
                description="Your latest sales, purchases, and inventory updates will show here."
              />
            ) : (
              <ul className="space-y-3">
                {data.recentActivity.slice(0, 5).map((act) => (
                  <li
                    key={act.id}
                    className="flex items-start justify-between gap-2 border-b border-[#F2F4F7] pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                          act.type === "sale"
                            ? "bg-[#10B981]"
                            : act.type === "purchase"
                              ? "bg-[#3478F6]"
                              : act.type === "stock"
                                ? "bg-[#8B5CF6]"
                                : "bg-[#F59E0B]"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-[#172033]">
                          {act.title}
                        </p>
                        <p className="truncate text-[11px] text-[#667085]">
                          {act.entity_name}
                        </p>
                      </div>
                    </div>
                    {act.amount !== null && (
                      <span className="shrink-0 text-[12px] font-bold text-[#172033]">
                        ₹{act.amount.toLocaleString("en-IN")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </ChartCard>
        </div>
      </div>

      {/* Today Dues & Payment Follow-ups Card */}
      {data.duesSnapshot && (
        <div className="mt-4 rounded-2xl border border-[#EAECF0] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172033]">
                Today Dues &amp; Payment Follow-ups
              </h3>
            </div>
            <Link
              href="/follow-ups"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3478F6] hover:underline"
            >
              <span>Open Payment Follow-ups</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Link
              href="/follow-ups?filter=due_today"
              className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 hover:border-indigo-400 transition-colors"
            >
              <div className="text-[11px] font-semibold text-[#667085]">Today&apos;s Due</div>
              <div className="mt-1 text-base font-bold text-[#172033]">
                ₹{Math.round(data.duesSnapshot.dueToday.amount).toLocaleString("en-IN")}
              </div>
              <div className="text-[11px] text-[#667085]">
                {data.duesSnapshot.dueToday.customerCount} customer(s) due today
              </div>
            </Link>
            <Link
              href="/follow-ups?filter=yesterday"
              className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 hover:border-indigo-400 transition-colors"
            >
              <div className="text-[11px] font-semibold text-[#667085]">Yesterday Pending</div>
              <div className="mt-1 text-base font-bold text-[#172033]">
                ₹{Math.round(data.duesSnapshot.yesterdayPending.amount).toLocaleString("en-IN")}
              </div>
              <div className="text-[11px] text-[#667085]">
                {data.duesSnapshot.yesterdayPending.customerCount} customer(s)
              </div>
            </Link>
            <Link
              href="/follow-ups?filter=overdue"
              className="rounded-xl border border-[#FECACA] bg-[#FEF2F2]/65 p-3 hover:border-rose-400 transition-colors"
            >
              <div className="text-[11px] font-semibold text-rose-600">Overdue Customers</div>
              <div className="mt-1 text-base font-bold text-[#172033]">
                ₹{Math.round(data.duesSnapshot.overdue.amount).toLocaleString("en-IN")}
              </div>
              <div className="text-[11px] text-[#667085]">
                {data.duesSnapshot.overdue.customerCount} customer(s) overdue
              </div>
            </Link>
            <Link
              href="/follow-ups?view=reminders"
              className="rounded-xl border border-[#E3EEFF] bg-[#EFF6FF]/65 p-3 hover:border-indigo-400 transition-colors"
            >
              <div className="text-[11px] font-semibold text-[#3478F6]">Scheduled Today</div>
              <div className="mt-1 text-base font-bold text-[#172033]">
                {data.duesSnapshot.scheduledToday.reminderCount} Follow-ups
              </div>
              <div className="text-[11px] text-[#667085]">
                {data.duesSnapshot.scheduledToday.customerCount} customer(s)
              </div>
            </Link>
          </div>
        </div>
      )}

      <QuickActionModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onSuccess={() => refreshDashboard()}
      />

      {/* Total Assets (Price-Wise) Popup */}
      <CustomModal
        open={assetsModalOpen}
        onClose={() => setAssetsModalOpen(false)}
        title="Total Assets — Price-Wise Breakdown"
        subtitle={`${session.activeBusiness.name} • Live Stock, Cash/Bank & Receivable Valuation`}
      >
        <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-[13px]">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3">
              <p className="text-[11px] text-[#667085]">Stock Assets</p>
              <p className="font-bold text-[#172033]">₹{stockAssetValue.toLocaleString("en-IN")}</p>
            </div>
            <div className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3">
              <p className="text-[11px] text-[#667085]">Cash & Bank</p>
              <p className="font-bold text-[#10B981]">₹{(cashBalance + bankBalance).toLocaleString("en-IN")}</p>
            </div>
            <div className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3">
              <p className="text-[11px] text-[#667085]">Receivables</p>
              <p className="font-bold text-[#3478F6]">₹{receivables.toLocaleString("en-IN")}</p>
            </div>
            <div className="rounded-xl border border-[#F59E0B]/30 bg-[#FFF7ED] p-3">
              <p className="text-[11px] text-[#B45309]">Total Assets</p>
              <p className="font-extrabold text-[#172033]">₹{totalAssetsValue.toLocaleString("en-IN")}</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#EAECF0]">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-[#EAECF0] bg-[#F7F8FA] text-[11px] font-semibold text-[#667085]">
                <tr>
                  <th className="px-3 py-2">Item Name</th>
                  <th className="px-3 py-2 text-right">Stock Qty</th>
                  <th className="px-3 py-2 text-right">Unit Price (₹)</th>
                  <th className="px-3 py-2 text-right">Asset Value (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {assetItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-[#667085]">
                      No stock items found. Add products or purchases to see price-wise assets.
                    </td>
                  </tr>
                ) : (
                  assetItems.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2 font-medium text-[#172033]">{item.name}</td>
                      <td className="px-3 py-2 text-right text-[#475467]">
                        {item.qty} {item.unit}
                      </td>
                      <td className="px-3 py-2 text-right text-[#475467]">
                        ₹{item.unitPrice.toLocaleString("en-IN")}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-[#172033]">
                        ₹{item.totalValue.toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </CustomModal>

      {/* Day Book Popup */}
      <CustomModal
        open={dayBookOpen}
        onClose={() => setDayBookOpen(false)}
        title="Day Book"
        subtitle="Daily register of Sales, Purchases, Receipts, Payments & Expenses"
      >
        <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                type="date"
                disabled={dayBookAllDates}
                value={dayBookDate}
                onChange={(e) => setDayBookDate(e.target.value)}
                className="h-9 rounded-xl border border-[#EAECF0] px-3 text-[12px]"
              />
              <label className="flex items-center gap-1.5 text-[12px] text-[#475467] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dayBookAllDates}
                  onChange={(e) => setDayBookAllDates(e.target.checked)}
                />
                Show All Dates
              </label>
            </div>
            <div className="flex gap-3 text-[12px]">
              <span className="font-semibold text-[#10B981]">
                Inflow: ₹{dayBookTotals.inflow.toLocaleString("en-IN")}
              </span>
              <span className="font-semibold text-[#EF4444]">
                Outflow: ₹{dayBookTotals.outflow.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#EAECF0]">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-[#EAECF0] bg-[#F7F8FA] text-[11px] font-semibold text-[#667085]">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Ref No</th>
                  <th className="px-3 py-2">Particulars</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {dayBookEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[#667085]">
                      No entries for this date. Toggle &quot;Show All Dates&quot; or create a transaction.
                    </td>
                  </tr>
                ) : (
                  dayBookEntries.map((t) => {
                    const isInflow =
                      t.category === "sale" ||
                      t.category === "customer_payment" ||
                      t.type === "receipt";
                    return (
                      <tr key={`${t.category}-${t.id}`}>
                        <td className="px-3 py-2 text-[#667085]">{t.date}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{t.referenceNo}</td>
                        <td className="px-3 py-2 font-medium text-[#172033]">{t.partyOrTitle}</td>
                        <td className="px-3 py-2">
                          <CustomBadge tone={isInflow ? "green" : "blue"}>
                            {t.type.replace("_", " ")}
                          </CustomBadge>
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-bold ${
                            isInflow ? "text-[#10B981]" : "text-[#EF4444]"
                          }`}
                        >
                          {isInflow ? "+" : "-"}₹{t.amount.toLocaleString("en-IN")}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </CustomModal>

      {/* Balance Sheet Popup */}
      <CustomModal
        open={balanceSheetOpen}
        onClose={() => setBalanceSheetOpen(false)}
        title="Balance Sheet"
        subtitle={`${session.activeBusiness.name} • Live Financial Position`}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-[13px]">
          <div className="rounded-xl border border-[#EAECF0] bg-white p-4 space-y-2.5">
            <h4 className="font-bold text-[#172033] border-b border-[#EAECF0] pb-2">
              Assets
            </h4>
            <div className="flex justify-between text-[#475467]">
              <span>Cash in Hand</span>
              <span className="font-semibold">₹{cashBalance.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-[#475467]">
              <span>Bank Balances</span>
              <span className="font-semibold">₹{bankBalance.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-[#475467]">
              <span>Stock / Inventory Value</span>
              <span className="font-semibold">₹{stockAssetValue.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-[#475467]">
              <span>Customer Receivables (Due)</span>
              <span className="font-semibold">₹{receivables.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between border-t border-[#EAECF0] pt-2 font-extrabold text-[#172033]">
              <span>Total Assets</span>
              <span>₹{totalAssetsValue.toLocaleString("en-IN")}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#EAECF0] bg-white p-4 space-y-2.5">
            <h4 className="font-bold text-[#172033] border-b border-[#EAECF0] pb-2">
              Liabilities &amp; Equity
            </h4>
            <div className="flex justify-between text-[#475467]">
              <span>Supplier Payables (Due)</span>
              <span className="font-semibold">₹{payables.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-[#475467]">
              <span>Customer Advances</span>
              <span className="font-semibold">₹{customerAdvances.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-[#475467]">
              <span>Net Profit / Retained Earnings</span>
              <span className="font-semibold">
                ₹{(liveAccounts?.kpis.netProfit ?? data.topMetrics.netProfit).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between text-[#475467]">
              <span>Owner&apos;s Capital &amp; Balancing</span>
              <span className="font-semibold">
                ₹
                {Math.max(
                  0,
                  Math.round(
                    totalAssetsValue -
                      payables -
                      customerAdvances -
                      (liveAccounts?.kpis.netProfit ?? data.topMetrics.netProfit)
                  )
                ).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#EAECF0] pt-2 font-extrabold text-[#172033]">
              <span>Total Liabilities &amp; Equity</span>
              <span>₹{totalAssetsValue.toLocaleString("en-IN")}</span>
            </div>
          </div>
        </div>
      </CustomModal>

      {/* KPI Calculation Breakdown & Source Drilldown Modal */}
      <CustomModal
        open={Boolean(kpiDrilldown) || kpiLoading}
        onClose={() => setKpiDrilldown(null)}
        title={kpiDrilldown ? `${kpiDrilldown.title} — Calculation Breakdown` : "Loading KPI..."}
        maxWidthClass="max-w-2xl"
      >
        {kpiLoading && !kpiDrilldown ? (
          <div className="py-8 text-center text-sm text-slate-500">Calculating breakdown...</div>
        ) : kpiDrilldown ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                Formula ({kpiDrilldown.bounds.label})
              </div>
              <div className="mt-0.5 text-sm font-medium text-slate-800">{kpiDrilldown.formula}</div>
              {kpiDrilldown.explanation && (
                <p className="mt-1 text-xs text-slate-600">{kpiDrilldown.explanation}</p>
              )}
              <div className="mt-1.5 text-xl font-bold text-indigo-900">
                ₹{kpiDrilldown.value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>

            {kpiDrilldown.breakdown.length > 0 && (
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
                {kpiDrilldown.breakdown.map((row, idx) => (
                  <div key={idx} className="flex items-center justify-between px-4 py-2 text-xs">
                    <span className="text-slate-700 font-medium">{row.label}</span>
                    <span className="font-bold text-slate-900">
                      {row.sign === "-" ? "- " : ""}₹{row.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {kpiDrilldown.sourceTransactions.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Source Transactions (Click to inspect full ledger &amp; journal)
                </h4>
                <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {kpiDrilldown.sourceTransactions.map((tx) => (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setTxDetailTarget({ id: tx.id, category: tx.category })}
                      className="w-full flex items-center justify-between px-4 py-2.5 text-left text-xs hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {tx.referenceNo} • {tx.partyName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {tx.date} • {tx.status}
                        </div>
                        {tx.meta && (
                          <div className="mt-0.5 text-[11px] text-indigo-700 font-medium">
                            {tx.meta}
                          </div>
                        )}
                      </div>
                      <div className="font-bold text-indigo-700">
                        ₹{tx.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </CustomModal>

      <TransactionDetailsModal
        open={Boolean(txDetailTarget)}
        id={txDetailTarget?.id ?? null}
        category={txDetailTarget?.category ?? null}
        onClose={() => setTxDetailTarget(null)}
        onNavigate={(href) => router.push(href)}
      />
    </PageContainer>
  );
}
