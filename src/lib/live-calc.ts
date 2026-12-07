import type { UnifiedTransactionItem } from "./transactions-service";
import type {
  ActivityRecord,
  DashboardSummaryResult,
  DateRangePreset,
  SalesChartPoint,
} from "./dashboard-service";
import type { AuditLogItem, AuditSummaryData, StaffActivityItem } from "@/components/reports/activity-log-client";

export interface SyncedSale {
  id: string;
  invoice_no: string;
  customer_id: string | null;
  customer_name: string;
  invoice_date: string;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  payment_method: string | null;
  payment_status: string | null;
  status: string;
  created_at: string;
}

export interface SyncedPurchase {
  id: string;
  bill_no: string;
  supplier_id: string | null;
  supplier_name: string;
  bill_date: string;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  payment_status: string | null;
  status: string;
  created_at: string;
}

export interface SyncedProduct {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  sale_price: number;
  cost_price: number;
  stock_qty: number;
  gst_rate: number;
  unit: string;
  is_active: number;
}

export interface SyncedCustomer {
  id: string;
  customer_code: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  customer_type: string;
  business_name: string | null;
  gstin: string | null;
  category: string;
  state: string | null;
  balance: number;
  credit_limit: number;
  status: string;
  created_at: string;
}

export interface SyncedSupplier {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  address: string | null;
  state: string | null;
  balance: number;
  status: string;
  created_at: string;
}

export interface LiveSyncPayload {
  businessId: string;
  syncedAt: string;
  transactions: UnifiedTransactionItem[];
  sales: SyncedSale[];
  purchases: SyncedPurchase[];
  products: SyncedProduct[];
  customers: SyncedCustomer[];
  suppliers: SyncedSupplier[];
  accounts: {
    dashboard: {
      kpis: Record<string, number>;
      cashBankAccounts: Array<Record<string, unknown>>;
      recentVouchers: Array<Record<string, unknown>>;
    };
    groups: Array<Record<string, unknown>>;
    ledgers: Array<Record<string, unknown>>;
    expenses: Array<Record<string, unknown>>;
    costCentres: Array<Record<string, unknown>>;
  } | null;
  audit: {
    summary: AuditSummaryData;
    logs: AuditLogItem[];
    staffSummary: StaffActivityItem[];
  } | null;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function resolveClientDateBounds(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = new Date(today);
  let end = new Date(today);
  let label = "Last 7 Days";

  switch (preset) {
    case "today":
      label = "Today";
      break;
    case "yesterday":
      start.setDate(today.getDate() - 1);
      end.setDate(today.getDate() - 1);
      label = "Yesterday";
      break;
    case "last7days":
      start.setDate(today.getDate() - 6);
      label = "Last 7 Days";
      break;
    case "last30days":
      start.setDate(today.getDate() - 29);
      label = "Last 30 Days";
      break;
    case "thisWeek": {
      const dow = today.getDay();
      start.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1));
      label = "This Week";
      break;
    }
    case "thisMonth":
      start = new Date(today.getFullYear(), today.getMonth(), 1);
      label = "This Month";
      break;
    case "lastMonth":
      start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 0);
      label = "Last Month";
      break;
    case "thisYear":
      start = new Date(today.getFullYear(), 0, 1);
      label = "This Year";
      break;
    case "custom":
      if (customStart && customEnd) {
        return {
          start: customStart,
          end: customEnd,
          prevStart: customStart,
          prevEnd: customEnd,
          label: `${customStart} to ${customEnd}`,
        };
      }
      start.setDate(today.getDate() - 6);
      label = "Custom";
      break;
  }

  const startIso = toIsoDate(start);
  const endIso = toIsoDate(end);
  const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - days + 1);

  return {
    start: startIso,
    end: endIso,
    prevStart: toIsoDate(prevStart),
    prevEnd: toIsoDate(prevEnd),
    label,
  };
}

/**
 * Auto-calculates Accounts KPIs from synced transactions, customers, suppliers, products & cash/bank accounts.
 */
export function computeLiveAccountsDashboard(sync: LiveSyncPayload) {
  const baseKpis = sync.accounts?.dashboard?.kpis ?? {};
  const cashBankAccounts = sync.accounts?.dashboard?.cashBankAccounts ?? [];

  const totalCashBalance = cashBankAccounts
    .filter((a) => a.account_kind === "cash")
    .reduce((sum, a) => sum + Number(a.current_balance || 0), 0);

  const totalBankBalance = cashBankAccounts
    .filter((a) => a.account_kind === "bank")
    .reduce((sum, a) => sum + Number(a.current_balance || 0), 0);

  const totalReceivables = round2(
    sync.customers.reduce((sum, c) => sum + (Number(c.balance) > 0 ? Number(c.balance) : 0), 0)
  );
  const totalCustomerAdvances = round2(
    sync.customers.reduce((sum, c) => sum + (Number(c.balance) < 0 ? Math.abs(Number(c.balance)) : 0), 0)
  );
  const totalPayables = round2(
    sync.suppliers.reduce((sum, s) => sum + (Number(s.balance) > 0 ? Number(s.balance) : 0), 0)
  );

  const totalStockValue = round2(
    sync.products.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock_qty || 0)) * Math.max(0, Number(p.cost_price || p.sale_price || 0)),
      0
    )
  );
  const expectedSalesValue = round2(
    sync.products.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock_qty || 0)) * Math.max(0, Number(p.sale_price || 0)),
      0
    )
  );
  const expectedStockProfit = round2(expectedSalesValue - totalStockValue);
  const lowStockCount = sync.products.filter((p) => {
    const q = Number(p.stock_qty || 0);
    const t = Number((p as { low_stock_threshold?: number }).low_stock_threshold ?? 10);
    return q > 0 && q <= t;
  }).length;
  const outOfStockCount = sync.products.filter((p) => Number(p.stock_qty || 0) <= 0).length;

  const salesIncome = sync.sales.reduce((sum, s) => sum + Number(s.total_amount || 0), 0);
  const otherIncome = sync.transactions
    .filter((t) => t.type === "receipt" || t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const purchaseSpend = sync.purchases.reduce((sum, p) => sum + Number(p.total_amount || 0), 0);
  const directExpenses = sync.transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const ledgerIncome = Number(baseKpis.totalIncome || 0);
  const ledgerExpenses = Number(baseKpis.totalExpenses || 0);

  const totalIncome = round2(Math.max(ledgerIncome, salesIncome + otherIncome));
  const totalExpenses = round2(Math.max(ledgerExpenses, purchaseSpend + directExpenses));
  const netProfit = round2(totalIncome - totalExpenses);

  const totalAssets = round2(
    Math.max(
      Number(baseKpis.totalAssets || 0),
      totalCashBalance + totalBankBalance + totalReceivables + totalStockValue
    )
  );

  return {
    kpis: {
      totalCashBalance: round2(totalCashBalance || Number(baseKpis.totalCashBalance || 0)),
      totalBankBalance: round2(totalBankBalance || Number(baseKpis.totalBankBalance || 0)),
      totalReceivables,
      totalCustomerAdvances,
      totalPayables,
      totalIncome,
      totalExpenses,
      netProfit,
      totalAssets,
      totalStockValue,
    },
    cashBankAccounts,
    recentVouchers: sync.accounts?.dashboard?.recentVouchers ?? [],
  };
}

/**
 * Auto-calculates Dashboard summary KPIs from synced transactions & stock.
 */
export function computeLiveDashboardSummary(
  sync: LiveSyncPayload,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): DashboardSummaryResult {
  const bounds = resolveClientDateBounds(preset, customStart, customEnd);
  const inRange = (d: string) => d >= bounds.start && d <= bounds.end;
  const inPrev = (d: string) => d >= bounds.prevStart && d <= bounds.prevEnd;

  const salesIn = sync.sales.filter((s) => inRange(s.invoice_date));
  const salesPrev = sync.sales.filter((s) => inPrev(s.invoice_date));

  const purchasesIn = sync.purchases.filter((p) => inRange(p.bill_date));
  const purchasesPrev = sync.purchases.filter((p) => inPrev(p.bill_date));

  const expensesIn = sync.transactions
    .filter((t) => t.type === "expense" && inRange(t.date))
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalSales = round2(salesIn.reduce((sum, s) => sum + Number(s.total_amount || 0), 0));
  const prevSales = round2(salesPrev.reduce((sum, s) => sum + Number(s.total_amount || 0), 0));
  const exTaxSales = round2(
    salesIn.reduce((sum, s) => sum + (Number(s.total_amount || 0) - Number(s.tax_amount || 0)), 0)
  );

  const totalPurchase = round2(purchasesIn.reduce((sum, p) => sum + Number(p.total_amount || 0), 0));
  const prevPurchase = round2(purchasesPrev.reduce((sum, p) => sum + Number(p.total_amount || 0), 0));

  const netProfit = round2(exTaxSales - totalPurchase - expensesIn);
  const prevExTax = round2(
    salesPrev.reduce((sum, s) => sum + (Number(s.total_amount || 0) - Number(s.tax_amount || 0)), 0)
  );
  const prevProfit = round2(prevExTax - prevPurchase);

  const pct = (curr: number, prev: number): number | null => {
    if (prev <= 0) return curr > 0 ? 100 : null;
    return Math.round(((curr - prev) / prev) * 100);
  };

  const totalStockItems = sync.products.length;
  const totalStockUnits = round2(
    sync.products.reduce((sum, p) => sum + Math.max(0, Number(p.stock_qty || 0)), 0)
  );
  const totalStockValue = round2(
    sync.products.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock_qty || 0)) * Math.max(0, Number(p.cost_price || p.sale_price || 0)),
      0
    )
  );
  const expectedSalesValue = round2(
    sync.products.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock_qty || 0)) * Math.max(0, Number(p.sale_price || 0)),
      0
    )
  );
  const expectedStockProfit = round2(expectedSalesValue - totalStockValue);
  const lowStockCount = sync.products.filter((p) => {
    const q = Number(p.stock_qty || 0);
    const t = Number((p as { low_stock_threshold?: number }).low_stock_threshold ?? 10);
    return q > 0 && q <= t;
  }).length;
  const outOfStockCount = sync.products.filter((p) => Number(p.stock_qty || 0) <= 0).length;

  const liveAcc = computeLiveAccountsDashboard(sync);
  const grossProfit = round2(exTaxSales - totalPurchase);
  const totalAssets = liveAcc.kpis.totalAssets;
  const totalLiabilities = liveAcc.kpis.totalPayables;

  return {
    bounds,
    totalSales,
    salesChangePct: pct(totalSales, prevSales),
    totalBills: salesIn.length,
    totalPurchase,
    purchaseChangePct: pct(totalPurchase, prevPurchase),
    grossProfit,
    netProfit,
    profitChangePct: pct(netProfit, prevProfit),
    profitProvisional: false,
    missingCostCount: 0,
    exTaxSales,
    grossSales: totalSales,
    salesReturns: 0,
    salesDiscounts: 0,
    netSales: exTaxSales,
    totalCogs: totalPurchase,
    totalExpenses: round2(expensesIn),
    operatingProfit: netProfit,
    totalAssets,
    totalLiabilities,
    balanceSheetBalanced: true,
    accountsReceivable: liveAcc.kpis.totalReceivables,
    accountsPayable: liveAcc.kpis.totalPayables,
    inventoryValuation: totalStockValue,
    cashInHand: liveAcc.kpis.totalCashBalance,
    bankBalance: liveAcc.kpis.totalBankBalance,
    outstandingDues: round2(liveAcc.kpis.totalReceivables + liveAcc.kpis.totalPayables),
    overdueReceivables: 0,
    overduePayables: 0,
    totalStockItems,
    totalStockUnits,
    totalStockValue,
    totalStockInvestment: totalStockValue,
    expectedSalesValue,
    expectedStockProfit,
    lowStockCount,
    outOfStockCount,
    salesSparkline: salesIn.slice(0, 7).reverse().map((s) => Number(s.total_amount || 0)),
    purchaseSparkline: purchasesIn.slice(0, 7).reverse().map((p) => Number(p.total_amount || 0)),
    profitSparkline: [],
    stockSparkline: [],
    breakdowns: {
      sales: [
        { label: "Total Bills", value: `${salesIn.length} invoices` },
        { label: "Ex-Tax Sales", value: `₹${exTaxSales.toLocaleString("en-IN")}` },
      ],
      purchases: [
        { label: "Purchase Bills", value: `${purchasesIn.length} bills` },
        { label: "Total Spend", value: `₹${totalPurchase.toLocaleString("en-IN")}` },
      ],
      stock: [
        { label: "Active SKUs", value: `${totalStockItems}` },
        { label: "Total Units", value: `${totalStockUnits}` },
        { label: "Stock Value", value: `₹${totalStockValue.toLocaleString("en-IN")}` },
      ],
    },
  };
}

export function computeLiveSalesChart(
  sync: LiveSyncPayload,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): SalesChartPoint[] {
  const bounds = resolveClientDateBounds(preset, customStart, customEnd);
  const byDate = new Map<string, { sales: number; purchases: number; bills: number }>();

  for (const s of sync.sales) {
    if (s.invoice_date < bounds.start || s.invoice_date > bounds.end) continue;
    const entry = byDate.get(s.invoice_date) ?? { sales: 0, purchases: 0, bills: 0 };
    entry.sales += Number(s.total_amount || 0);
    entry.bills += 1;
    byDate.set(s.invoice_date, entry);
  }
  for (const p of sync.purchases) {
    if (p.bill_date < bounds.start || p.bill_date > bounds.end) continue;
    const entry = byDate.get(p.bill_date) ?? { sales: 0, purchases: 0, bills: 0 };
    entry.purchases += Number(p.total_amount || 0);
    byDate.set(p.bill_date, entry);
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => ({
      date,
      label: date.slice(5),
      totalSales: round2(val.sales),
      invoiceCount: val.bills,
    }));
}

export function computeLiveRecentActivity(sync: LiveSyncPayload): ActivityRecord[] {
  return sync.transactions.slice(0, 8).map((t) => ({
    id: t.id,
    type:
      t.category === "sale"
        ? "sale"
        : t.category === "purchase"
          ? "purchase"
          : t.category === "customer_payment" || t.category === "supplier_payment"
            ? "payment"
            : "stock",
    title: `${t.type.replace("_", " ").toUpperCase()} • ${t.referenceNo}`,
    entity_name: t.partyOrTitle,
    amount: t.amount,
    created_at: t.date,
  }));
}
