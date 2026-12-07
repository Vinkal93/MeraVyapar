import { getDb } from "./db";
import { fromPaise, toPaise } from "./accounting-engine";
import { getBalanceSheet, getProfitAndLoss, listCashBankAccounts } from "./accounting-service";

export type DateRangePreset =
  | "today"
  | "yesterday"
  | "last7days"
  | "last30days"
  | "thisWeek"
  | "thisMonth"
  | "lastMonth"
  | "thisYear"
  | "thisFinancialYear"
  | "custom";

export interface DateBounds {
  start: string;
  end: string;
  prevStart: string;
  prevEnd: string;
  label: string;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function resolveDateBounds(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): DateBounds {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = new Date(today);
  let end = new Date(today);
  let label = "Last 7 Days";

  switch (preset) {
    case "today": {
      label = "Today";
      break;
    }
    case "yesterday": {
      start.setDate(today.getDate() - 1);
      end.setDate(today.getDate() - 1);
      label = "Yesterday";
      break;
    }
    case "last7days": {
      start.setDate(today.getDate() - 6);
      label = "Last 7 Days";
      break;
    }
    case "last30days": {
      start.setDate(today.getDate() - 29);
      label = "Last 30 Days";
      break;
    }
    case "thisWeek": {
      const dayOfWeek = today.getDay();
      const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      start.setDate(today.getDate() - diffToMonday);
      label = "This Week";
      break;
    }
    case "thisMonth": {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
      label = "This Month";
      break;
    }
    case "lastMonth": {
      start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 0);
      label = "Last Month";
      break;
    }
    case "thisYear": {
      start = new Date(today.getFullYear(), 0, 1);
      label = "This Year";
      break;
    }
    case "thisFinancialYear": {
      const fyStartYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
      start = new Date(fyStartYear, 3, 1);
      label = `FY ${fyStartYear}-${String((fyStartYear + 1) % 100).padStart(2, "0")}`;
      break;
    }
    case "custom": {
      if (customStart && customEnd) {
        start = new Date(customStart);
        end = new Date(customEnd);
        label = `${customStart} – ${customEnd}`;
      } else {
        start.setDate(today.getDate() - 6);
        label = "Custom Range";
      }
      break;
    }
  }

  const dayCount = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1
  );
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (dayCount - 1));

  return {
    start: toIsoDate(start),
    end: toIsoDate(end),
    prevStart: toIsoDate(prevStart),
    prevEnd: toIsoDate(prevEnd),
    label,
  };
}

export function calcPctChange(current: number, previous: number): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

export interface DashboardBreakdownItem {
  label: string;
  value: string;
  note?: string;
}

export interface DashboardSummaryResult {
  bounds: DateBounds;
  totalSales: number;
  salesChangePct: number | null;
  totalBills: number;
  totalPurchase: number;
  purchaseChangePct: number | null;
  grossProfit: number;
  netProfit: number;
  profitChangePct: number | null;
  profitProvisional: boolean;
  missingCostCount: number;
  exTaxSales: number;
  grossSales: number;
  salesReturns: number;
  salesDiscounts: number;
  netSales: number;
  totalCogs: number;
  totalExpenses: number;
  operatingProfit: number;
  totalAssets: number;
  totalLiabilities: number;
  balanceSheetBalanced: boolean;
  accountsReceivable: number;
  accountsPayable: number;
  inventoryValuation: number;
  cashInHand: number;
  bankBalance: number;
  outstandingDues: number;
  overdueReceivables: number;
  overduePayables: number;
  totalStockItems: number;
  totalStockUnits: number;
  totalStockValue: number;
  totalStockInvestment: number;
  expectedSalesValue: number;
  expectedStockProfit: number;
  lowStockCount: number;
  outOfStockCount: number;
  salesSparkline: number[];
  purchaseSparkline: number[];
  profitSparkline: number[];
  stockSparkline: number[];
  breakdowns: {
    sales: DashboardBreakdownItem[];
    purchases: DashboardBreakdownItem[];
    stock: DashboardBreakdownItem[];
  };
}

function queryPeriodTotals(businessId: string, start: string, end: string) {
  const db = getDb();

  const salesRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(total_amount - return_amount), 0) as net_sales,
         COALESCE(SUM(total_amount - tax_amount - return_amount), 0) as ex_tax_sales,
         COUNT(*) as bill_count
       FROM sales_invoices
       WHERE business_id = ?
         AND status = 'confirmed'
         AND invoice_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as {
    net_sales: number;
    ex_tax_sales: number;
    bill_count: number;
  };

  const purchaseRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount - return_amount), 0) as net_purchase
       FROM purchase_invoices
       WHERE business_id = ?
         AND status = 'confirmed'
         AND bill_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as { net_purchase: number };

  const cogsRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(si.quantity * si.cost_price), 0) as total_cogs,
         SUM(CASE WHEN si.cost_price <= 0 THEN 1 ELSE 0 END) as missing_cost_count
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       WHERE inv.business_id = ?
         AND inv.status = 'confirmed'
         AND inv.invoice_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as {
    total_cogs: number;
    missing_cost_count: number | null;
  };

  const expenseRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) as total_expenses
       FROM expenses
       WHERE business_id = ?
         AND expense_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as { total_expenses: number };

  const netProfit =
    salesRow.ex_tax_sales - cogsRow.total_cogs - expenseRow.total_expenses;
  const profitProvisional = (cogsRow.missing_cost_count ?? 0) > 0;

  return {
    netSales: salesRow.net_sales,
    exTaxSales: salesRow.ex_tax_sales,
    totalCogs: cogsRow.total_cogs,
    totalExpenses: expenseRow.total_expenses,
    billCount: salesRow.bill_count,
    netPurchase: purchaseRow.net_purchase,
    netProfit,
    profitProvisional,
  };
}

export function getDashboardSummary(
  businessId: string,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): DashboardSummaryResult {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const current = queryPeriodTotals(businessId, bounds.start, bounds.end);
  const previous = queryPeriodTotals(businessId, bounds.prevStart, bounds.prevEnd);

  const db = getDb();
  const stockRow = db
    .prepare(
      `SELECT
         COUNT(*) as sku_count,
         COALESCE(SUM(stock_qty), 0) as total_units,
         COALESCE(SUM(CASE WHEN stock_qty > 0 THEN stock_qty * COALESCE(cost_price, 0) ELSE 0 END), 0) as total_value,
         COALESCE(SUM(CASE WHEN stock_qty > 0 THEN stock_qty * COALESCE(sale_price, 0) ELSE 0 END), 0) as expected_sales_value,
         SUM(CASE WHEN stock_qty > 0 AND stock_qty <= COALESCE(low_stock_threshold, 10) THEN 1 ELSE 0 END) as low_stock_count,
         SUM(CASE WHEN stock_qty <= 0 THEN 1 ELSE 0 END) as out_of_stock_count
       FROM products
       WHERE business_id = ? AND is_active = 1`
    )
    .get(businessId) as {
    sku_count: number;
    total_units: number;
    total_value: number;
    expected_sales_value: number;
    low_stock_count: number | null;
    out_of_stock_count: number | null;
  };

  const dailySales = db
    .prepare(
      `SELECT invoice_date as d, COALESCE(SUM(total_amount - return_amount), 0) as total
       FROM sales_invoices
       WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?
       GROUP BY invoice_date
       ORDER BY invoice_date ASC`
    )
    .all(businessId, bounds.start, bounds.end) as Array<{ d: string; total: number }>;

  const dailyPurchases = db
    .prepare(
      `SELECT bill_date as d, COALESCE(SUM(total_amount - return_amount), 0) as total
       FROM purchase_invoices
       WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?
       GROUP BY bill_date
       ORDER BY bill_date ASC`
    )
    .all(businessId, bounds.start, bounds.end) as Array<{ d: string; total: number }>;

  const salesSparkline = dailySales.map((r) => r.total);
  const purchaseSparkline = dailyPurchases.map((r) => r.total);

  const salesBreakdownRows = db
    .prepare(
      `SELECT invoice_no, customer_name, invoice_date, (total_amount - return_amount) as amt
       FROM sales_invoices
       WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?
       ORDER BY created_at DESC LIMIT 8`
    )
    .all(businessId, bounds.start, bounds.end) as Array<{
    invoice_no: string;
    customer_name: string;
    invoice_date: string;
    amt: number;
  }>;

  const purchaseBreakdownRows = db
    .prepare(
      `SELECT bill_no, supplier_name, bill_date, (total_amount - return_amount) as amt
       FROM purchase_invoices
       WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?
       ORDER BY created_at DESC LIMIT 8`
    )
    .all(businessId, bounds.start, bounds.end) as Array<{
    bill_no: string;
    supplier_name: string;
    bill_date: string;
    amt: number;
  }>;

  const stockBreakdownRows = db
    .prepare(
      `SELECT name, sku, stock_qty, unit
       FROM products
       WHERE business_id = ? AND is_active = 1
       ORDER BY stock_qty DESC LIMIT 8`
    )
    .all(businessId) as Array<{
    name: string;
    sku: string;
    stock_qty: number;
    unit: string;
  }>;

  const pl = getProfitAndLoss(businessId, bounds.start, bounds.end);
  const prevPl = getProfitAndLoss(businessId, bounds.prevStart, bounds.prevEnd);
  const bs = getBalanceSheet(businessId);
  const cbAccounts = listCashBankAccounts(businessId);

  const cashInHandPaise = cbAccounts
    .filter((a) => a.account_kind === "cash")
    .reduce((sum, a) => sum + toPaise(Number(a.current_balance || 0)), 0);
  const bankBalancePaise = cbAccounts
    .filter((a) => a.account_kind === "bank")
    .reduce((sum, a) => sum + toPaise(Number(a.current_balance || 0)), 0);

  const arRow = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as total_ar
       FROM customers WHERE business_id = ?`
    )
    .get(businessId) as { total_ar: number };

  const apRow = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as total_ap
       FROM suppliers WHERE business_id = ?`
    )
    .get(businessId) as { total_ap: number };

  const todayIso = toIsoDate(new Date());
  const overdueArRow = db
    .prepare(
      `SELECT COALESCE(SUM(COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0))), 0) as overdue_ar
       FROM sales_invoices
       WHERE business_id = ?
         AND status IN ('confirmed', 'partial', 'unpaid')
         AND COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) > 0
         AND due_date IS NOT NULL
         AND due_date != ''
         AND due_date < ?`
    )
    .get(businessId, todayIso) as { overdue_ar: number };

  const overdueApRow = db
    .prepare(
      `SELECT COALESCE(SUM(COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0))), 0) as overdue_ap
       FROM purchase_invoices
       WHERE business_id = ?
         AND status != 'cancelled'
         AND COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) > 0
         AND due_date IS NOT NULL
         AND due_date != ''
         AND due_date < ?`
    )
    .get(businessId, todayIso) as { overdue_ap: number };

  const useAccountingPL = pl.revenue !== 0 || pl.cogs !== 0 || pl.operatingExpenses !== 0 || pl.operatingIncome !== 0;
  const effectiveGrossProfit = useAccountingPL ? pl.grossProfit : current.exTaxSales - current.totalCogs;
  const effectiveNetProfit = useAccountingPL ? pl.netProfit : current.netProfit;
  const effectivePrevNetProfit =
    prevPl.revenue !== 0 || prevPl.cogs !== 0 || prevPl.operatingExpenses !== 0
      ? prevPl.netProfit
      : previous.netProfit;

  const totalAssetsValue = bs.totalAssets;
  const totalLiabilitiesValue = bs.totalLiabilities;
  const accountsReceivableValue = fromPaise(toPaise(arRow.total_ar));
  const accountsPayableValue = fromPaise(toPaise(apRow.total_ap));
  const inventoryValuationValue = fromPaise(toPaise(stockRow.total_value));
  const outstandingDuesValue = fromPaise(toPaise(arRow.total_ar) + toPaise(apRow.total_ap));

  const dailyProfitSparkline = dailySales.map((r) => {
    const dayCogsRow = db
      .prepare(
        `SELECT COALESCE(SUM(si.quantity * COALESCE(p.cost_price, 0)), 0) as day_cogs
         FROM sales_items si
         JOIN sales_invoices inv ON inv.id = si.invoice_id
         LEFT JOIN products p ON p.id = si.product_id
         WHERE inv.business_id = ? AND inv.status != 'cancelled' AND inv.invoice_date = ?`
      )
      .get(businessId, r.d) as { day_cogs: number };
    return Math.round(r.total - (dayCogsRow.day_cogs || 0));
  });

  return {
    bounds,
    totalSales: current.netSales,
    salesChangePct: calcPctChange(current.netSales, previous.netSales),
    totalBills: current.billCount,
    totalPurchase: current.netPurchase,
    purchaseChangePct: calcPctChange(current.netPurchase, previous.netPurchase),
    grossProfit: effectiveGrossProfit,
    netProfit: effectiveNetProfit,
    profitChangePct: calcPctChange(effectiveNetProfit, effectivePrevNetProfit),
    profitProvisional: pl.profitProvisional || current.profitProvisional,
    missingCostCount: pl.missingCostCount,
    exTaxSales: useAccountingPL ? pl.netSales : current.exTaxSales,
    grossSales: pl.grossSales,
    salesReturns: pl.salesReturns,
    salesDiscounts: pl.salesDiscounts,
    netSales: pl.netSales,
    totalCogs: useAccountingPL ? pl.cogs : current.totalCogs,
    totalExpenses: useAccountingPL ? pl.operatingExpenses : current.totalExpenses,
    operatingProfit: pl.operatingProfit,
    totalAssets: totalAssetsValue,
    totalLiabilities: totalLiabilitiesValue,
    balanceSheetBalanced: bs.isBalanced,
    accountsReceivable: accountsReceivableValue,
    accountsPayable: accountsPayableValue,
    inventoryValuation: inventoryValuationValue,
    cashInHand: fromPaise(cashInHandPaise),
    bankBalance: fromPaise(bankBalancePaise),
    outstandingDues: outstandingDuesValue,
    overdueReceivables: fromPaise(toPaise(overdueArRow.overdue_ar)),
    overduePayables: fromPaise(toPaise(overdueApRow.overdue_ap)),
    totalStockItems: stockRow.sku_count,
    totalStockUnits: stockRow.total_units,
    totalStockValue: Math.round(stockRow.total_value),
    totalStockInvestment: inventoryValuationValue,
    expectedSalesValue: fromPaise(toPaise(stockRow.expected_sales_value)),
    expectedStockProfit: fromPaise(
      toPaise(stockRow.expected_sales_value) - toPaise(stockRow.total_value)
    ),
    lowStockCount: stockRow.low_stock_count ?? 0,
    outOfStockCount: stockRow.out_of_stock_count ?? 0,
    salesSparkline,
    purchaseSparkline,
    profitSparkline: dailyProfitSparkline,
    stockSparkline: [stockRow.sku_count],
    breakdowns: {
      sales: salesBreakdownRows.map((r) => ({
        label: `${r.invoice_no} • ${r.customer_name}`,
        value: `₹${Math.round(r.amt).toLocaleString("en-IN")}`,
        note: r.invoice_date,
      })),
      purchases: purchaseBreakdownRows.map((r) => ({
        label: `${r.bill_no} • ${r.supplier_name}`,
        value: `₹${Math.round(r.amt).toLocaleString("en-IN")}`,
        note: r.bill_date,
      })),
      stock: stockBreakdownRows.map((r) => ({
        label: `${r.name} (${r.sku})`,
        value: `${r.stock_qty} ${r.unit || "pcs"}`,
      })),
    },
  };
}

export interface SalesChartPoint {
  date: string;
  label: string;
  totalSales: number;
  invoiceCount: number;
}

export function getSalesOverview(
  businessId: string,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): { bounds: DateBounds; points: SalesChartPoint[] } {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT
         invoice_date as date,
         COALESCE(SUM(total_amount - return_amount), 0) as total_sales,
         COUNT(*) as invoice_count
       FROM sales_invoices
       WHERE business_id = ?
         AND status = 'confirmed'
         AND invoice_date BETWEEN ? AND ?
       GROUP BY invoice_date
       ORDER BY invoice_date ASC`
    )
    .all(businessId, bounds.start, bounds.end) as Array<{
    date: string;
    total_sales: number;
    invoice_count: number;
  }>;

  const byDate = new Map(rows.map((r) => [r.date, r]));
  const points: SalesChartPoint[] = [];
  const startD = new Date(bounds.start);
  const endD = new Date(bounds.end);
  const totalDays =
    Math.round((endD.getTime() - startD.getTime()) / (24 * 60 * 60 * 1000)) + 1;

  if (totalDays <= 31) {
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(startD);
      d.setDate(startD.getDate() + i);
      const iso = toIsoDate(d);
      const hit = byDate.get(iso);
      points.push({
        date: iso,
        label: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        totalSales: hit?.total_sales ?? 0,
        invoiceCount: hit?.invoice_count ?? 0,
      });
    }
  } else {
    for (const r of rows) {
      const d = new Date(r.date);
      points.push({
        date: r.date,
        label: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        totalSales: r.total_sales,
        invoiceCount: r.invoice_count,
      });
    }
  }

  return { bounds, points };
}

export interface TopProductItem {
  productId: string | null;
  productName: string;
  totalSales: number;
  totalQty: number;
  unit: string;
}

export function getTopSellingProducts(
  businessId: string,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  limit = 5
): TopProductItem[] {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT
         si.product_id as productId,
         COALESCE(p.name, si.product_name) as productName,
         COALESCE(p.unit, 'pcs') as unit,
         COALESCE(SUM(si.line_total), 0) as totalSales,
         COALESCE(SUM(si.quantity), 0) as totalQty
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       LEFT JOIN products p ON p.id = si.product_id
       WHERE inv.business_id = ?
         AND inv.status = 'confirmed'
         AND inv.invoice_date BETWEEN ? AND ?
       GROUP BY COALESCE(si.product_id, si.product_name)
       ORDER BY totalSales DESC
       LIMIT ?`
    )
    .all(businessId, bounds.start, bounds.end, limit) as TopProductItem[];

  return rows.map((r) => ({ ...r }));
}

export interface ActivityRecord {
  id: string;
  type: string;
  title: string;
  entity_name: string;
  amount: number | null;
  created_at: string;
}

export function getRecentActivities(
  businessId: string,
  limit = 8
): ActivityRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, type, title, entity_name, amount, created_at
       FROM activities
       WHERE business_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(businessId, limit) as ActivityRecord[];
  return rows.map((r) => ({ ...r }));
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string;
  type: string;
}

export function getBusinessCalendarEvents(
  businessId: string,
  year: number,
  month: number
): CalendarEventItem[] {
  const db = getDb();
  const monthStr = String(month + 1).padStart(2, "0");
  const start = `${year}-${monthStr}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const end = `${year}-${monthStr}-${String(lastDay).padStart(2, "0")}`;

  const customEvents = db
    .prepare(
      `SELECT id, title, event_date as date, event_type as type
       FROM calendar_events
       WHERE business_id = ? AND event_date BETWEEN ? AND ?`
    )
    .all(businessId, start, end) as CalendarEventItem[];

  const duePurchases = db
    .prepare(
      `SELECT id, 'Supplier Due: ' || supplier_name as title, due_date as date, 'payment' as type
       FROM purchase_invoices
       WHERE business_id = ? AND status = 'confirmed' AND due_date BETWEEN ? AND ?`
    )
    .all(businessId, start, end) as CalendarEventItem[];

  const dueSales = db
    .prepare(
      `SELECT id, 'Receivable: ' || customer_name as title, due_date as date, 'receivable' as type
       FROM sales_invoices
       WHERE business_id = ? AND status = 'confirmed' AND due_date BETWEEN ? AND ?`
    )
    .all(businessId, start, end) as CalendarEventItem[];

  return [...customEvents, ...duePurchases, ...dueSales].map((e) => ({ ...e }));
}

export interface SearchResultGroup {
  category: "Products" | "Customers" | "Suppliers" | "Sales Invoices" | "Purchase Bills";
  items: Array<{
    id: string;
    title: string;
    subtitle: string;
    href: string;
  }>;
}

export function globalSearch(
  businessId: string,
  rawQuery: string
): SearchResultGroup[] {
  const q = rawQuery.trim();
  if (!q) return [];
  const like = `%${q}%`;
  const db = getDb();

  const products = db
    .prepare(
      `SELECT id, name, sku, sale_price, stock_qty
       FROM products
       WHERE business_id = ? AND is_active = 1 AND (name LIKE ? OR sku LIKE ?)
       LIMIT 5`
    )
    .all(businessId, like, like) as Array<{
    id: string;
    name: string;
    sku: string;
    sale_price: number;
    stock_qty: number;
  }>;

  const customers = db
    .prepare(
      `SELECT id, name, phone, email, gstin, party_code, balance, COALESCE(is_active, 1) as is_active
       FROM customers
       WHERE business_id = ?
         AND (name LIKE ? OR COALESCE(phone, '') LIKE ? OR COALESCE(email, '') LIKE ? OR COALESCE(gstin, '') LIKE ? OR COALESCE(party_code, '') LIKE ?)
       LIMIT 8`
    )
    .all(businessId, like, like, like, like, like) as Array<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    gstin: string | null;
    party_code: string | null;
    balance: number;
    is_active: number;
  }>;

  const suppliers = db
    .prepare(
      `SELECT id, name, phone, email, gstin, party_code, balance, COALESCE(is_active, 1) as is_active
       FROM suppliers
       WHERE business_id = ?
         AND (name LIKE ? OR COALESCE(phone, '') LIKE ? OR COALESCE(email, '') LIKE ? OR COALESCE(gstin, '') LIKE ? OR COALESCE(party_code, '') LIKE ?)
       LIMIT 8`
    )
    .all(businessId, like, like, like, like, like) as Array<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    gstin: string | null;
    party_code: string | null;
    balance: number;
    is_active: number;
  }>;

  const sales = db
    .prepare(
      `SELECT id, invoice_no, customer_name, total_amount
       FROM sales_invoices
       WHERE business_id = ? AND (invoice_no LIKE ? OR customer_name LIKE ?)
       LIMIT 5`
    )
    .all(businessId, like, like) as Array<{
    id: string;
    invoice_no: string;
    customer_name: string;
    total_amount: number;
  }>;

  const purchases = db
    .prepare(
      `SELECT id, bill_no, supplier_name, total_amount
       FROM purchase_invoices
       WHERE business_id = ? AND (bill_no LIKE ? OR supplier_name LIKE ?)
       LIMIT 5`
    )
    .all(businessId, like, like) as Array<{
    id: string;
    bill_no: string;
    supplier_name: string;
    total_amount: number;
  }>;

  const groups: SearchResultGroup[] = [];
  if (products.length > 0) {
    groups.push({
      category: "Products",
      items: products.map((p) => ({
        id: p.id,
        title: p.name,
        subtitle: `SKU: ${p.sku} • ₹${p.sale_price.toLocaleString("en-IN")} • Stock: ${p.stock_qty}`,
        href: "/inventory",
      })),
    });
  }
  if (customers.length > 0) {
    groups.push({
      category: "Customers",
      items: customers.map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: `Customer${c.phone ? ` • ${c.phone}` : ""}${c.gstin ? ` • ${c.gstin}` : ""} • Due: ₹${Math.round(Number(c.balance || 0)).toLocaleString("en-IN")} • ${c.is_active ? "Active" : "Archived"}`,
        href: `/customers?partyId=${encodeURIComponent(c.id)}`,
      })),
    });
  }
  if (suppliers.length > 0) {
    groups.push({
      category: "Suppliers",
      items: suppliers.map((s) => ({
        id: s.id,
        title: s.name,
        subtitle: `Supplier${s.phone ? ` • ${s.phone}` : ""}${s.gstin ? ` • ${s.gstin}` : ""} • Payable: ₹${Math.round(Number(s.balance || 0)).toLocaleString("en-IN")} • ${s.is_active ? "Active" : "Archived"}`,
        href: `/suppliers?partyId=${encodeURIComponent(s.id)}`,
      })),
    });
  }
  if (sales.length > 0) {
    groups.push({
      category: "Sales Invoices",
      items: sales.map((s) => ({
        id: s.id,
        title: s.invoice_no,
        subtitle: `${s.customer_name} • ₹${s.total_amount.toLocaleString("en-IN")}`,
        href: "/sales",
      })),
    });
  }
  if (purchases.length > 0) {
    groups.push({
      category: "Purchase Bills",
      items: purchases.map((p) => ({
        id: p.id,
        title: p.bill_no,
        subtitle: `${p.supplier_name} • ₹${p.total_amount.toLocaleString("en-IN")}`,
        href: "/purchase",
      })),
    });
  }

  return groups;
}

export type DashboardKpiKey =
  | "totalSales"
  | "totalPurchase"
  | "totalCogs"
  | "operatingExpenses"
  | "grossProfit"
  | "netProfit"
  | "totalAssets"
  | "totalLiabilities"
  | "accountsReceivable"
  | "accountsPayable"
  | "inventoryValuation"
  | "expectedSalesValue"
  | "expectedStockProfit"
  | "cashInHand"
  | "bankBalance"
  | "outstandingDues"
  | "overdueReceivables"
  | "overduePayables";

export interface KpiDrilldownResult {
  kpiKey: DashboardKpiKey;
  title: string;
  formula: string;
  explanation?: string;
  value: number;
  bounds: DateBounds;
  breakdown: Array<{ label: string; amount: number; sign?: "+" | "-" | "=" }>;
  sourceTransactions: Array<{
    id: string;
    category: string;
    referenceNo: string;
    partyName: string;
    date: string;
    amount: number;
    status: string;
    meta?: string;
  }>;
}

export function getKpiDrilldown(
  businessId: string,
  kpiKey: DashboardKpiKey,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): KpiDrilldownResult {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const summary = getDashboardSummary(businessId, preset, customStart, customEnd);
  const pl = getProfitAndLoss(businessId, bounds.start, bounds.end);
  const bs = getBalanceSheet(businessId);
  const db = getDb();
  const todayIso = toIsoDate(new Date());

  const recentSales = () =>
    (
      db
        .prepare(
          `SELECT id, invoice_no as ref, customer_name as party, invoice_date as dt, (total_amount - return_amount) as amt, status
           FROM sales_invoices
           WHERE business_id = ? AND status != 'cancelled' AND invoice_date BETWEEN ? AND ?
           ORDER BY invoice_date DESC, created_at DESC LIMIT 20`
        )
        .all(businessId, bounds.start, bounds.end) as Array<{
        id: string;
        ref: string;
        party: string;
        dt: string;
        amt: number;
        status: string;
      }>
    ).map((r) => ({
      id: r.id,
      category: "sale",
      referenceNo: r.ref,
      partyName: r.party,
      date: r.dt,
      amount: r.amt,
      status: r.status,
    }));

  const recentPurchases = () =>
    (
      db
        .prepare(
          `SELECT id, bill_no as ref, supplier_name as party, bill_date as dt, (total_amount - return_amount) as amt, status
           FROM purchase_invoices
           WHERE business_id = ? AND status != 'cancelled' AND bill_date BETWEEN ? AND ?
           ORDER BY bill_date DESC, created_at DESC LIMIT 20`
        )
        .all(businessId, bounds.start, bounds.end) as Array<{
        id: string;
        ref: string;
        party: string;
        dt: string;
        amt: number;
        status: string;
      }>
    ).map((r) => ({
      id: r.id,
      category: "purchase",
      referenceNo: r.ref,
      partyName: r.party,
      date: r.dt,
      amount: r.amt,
      status: r.status,
    }));

  switch (kpiKey) {
    case "totalSales":
      return {
        kpiKey,
        title: "Total Sales",
        formula: "Gross Sales - Sales Discounts - Sales Returns (Net of GST = ₹" + pl.netSales.toLocaleString("en-IN") + ")",
        value: summary.totalSales,
        bounds,
        breakdown: [
          { label: "Gross Sales (Subtotal)", amount: pl.grossSales, sign: "+" },
          { label: "Sales Discounts", amount: pl.salesDiscounts, sign: "-" },
          { label: "Sales Returns (Ex-GST)", amount: pl.salesReturns, sign: "-" },
          { label: "Net Sales (Ex-GST)", amount: pl.netSales, sign: "=" },
          { label: "Net Sales (Incl. GST)", amount: summary.totalSales, sign: "=" },
        ],
        sourceTransactions: recentSales(),
      };
    case "totalPurchase":
      return {
        kpiKey,
        title: "Total Purchase",
        formula: "Gross Purchases - Purchase Discounts - Purchase Returns",
        value: summary.totalPurchase,
        bounds,
        breakdown: [
          { label: "Gross Purchases (Subtotal)", amount: pl.grossPurchases, sign: "+" },
          { label: "Purchase Discounts", amount: pl.purchaseDiscounts, sign: "-" },
          { label: "Purchase Returns (Ex-GST)", amount: pl.purchaseReturns, sign: "-" },
          { label: "Net Purchases (Ex-GST)", amount: pl.netPurchases, sign: "=" },
          { label: "Net Purchases (Incl. GST)", amount: summary.totalPurchase, sign: "=" },
        ],
        sourceTransactions: recentPurchases(),
      };
    case "grossProfit":
      return {
        kpiKey,
        title: "Gross Profit",
        formula: "Net Sales (Ex-GST) - Cost of Goods Sold (COGS)",
        value: summary.grossProfit,
        bounds,
        breakdown: [
          { label: "Net Sales (Ex-GST)", amount: summary.exTaxSales, sign: "+" },
          { label: "Cost of Goods Sold (COGS)", amount: summary.totalCogs, sign: "-" },
          { label: "Gross Profit", amount: summary.grossProfit, sign: "=" },
        ],
        sourceTransactions: recentSales(),
      };
    case "totalCogs":
      return {
        kpiKey,
        title: "Cost of Goods Sold (COGS)",
        formula: "Sum of (Sold Quantity × Weighted Average Purchase Cost)",
        explanation:
          "This is the actual purchase cost of only the items you sold in this period. Unsold stock remains in your inventory asset.",
        value: summary.totalCogs,
        bounds,
        breakdown: [
          { label: "Net Ex-Tax Sales Revenue", amount: summary.exTaxSales, sign: "+" },
          { label: "Cost of Goods Sold (COGS)", amount: summary.totalCogs, sign: "-" },
          { label: "Gross Profit", amount: summary.grossProfit, sign: "=" },
        ],
        sourceTransactions: recentSales(),
      };
    case "operatingExpenses":
      return {
        kpiKey,
        title: "Operating Expenses",
        formula: "Rent + Salary + Electricity + Marketing + Other Shop Expenses",
        explanation:
          "Day-to-day shop running expenses (excluding stock purchases). These reduce your Gross Profit to give Net Profit.",
        value: summary.totalExpenses,
        bounds,
        breakdown: [
          { label: "Gross Profit", amount: summary.grossProfit, sign: "+" },
          { label: "Operating Expenses", amount: summary.totalExpenses, sign: "-" },
          { label: "Net Profit", amount: summary.netProfit, sign: "=" },
        ],
        sourceTransactions: [],
      };
    case "netProfit":
      return {
        kpiKey,
        title: "Net Profit",
        formula: "Sales Revenue (−) COGS = Gross Profit (−) Operating Expenses = Net Profit",
        explanation:
          "Your real take-home business profit after subtracting both the purchase cost of sold goods and all shop expenses.",
        value: summary.netProfit,
        bounds,
        breakdown: [
          { label: "Net Sales (Ex-GST)", amount: summary.exTaxSales, sign: "+" },
          { label: "Cost of Goods Sold (COGS)", amount: summary.totalCogs, sign: "-" },
          { label: "Gross Profit", amount: summary.grossProfit, sign: "=" },
          { label: "Operating Income", amount: pl.operatingIncome, sign: "+" },
          { label: "Operating Expenses", amount: summary.totalExpenses, sign: "-" },
          { label: "Net Profit", amount: summary.netProfit, sign: "=" },
        ],
        sourceTransactions: recentSales(),
      };
    case "totalAssets":
      return {
        kpiKey,
        title: "Total Assets",
        formula: "Cash + Bank + Accounts Receivable + Inventory + Other Assets",
        value: bs.totalAssets,
        bounds,
        breakdown: bs.assets.map((a) => ({
          label: `${a.name} (${a.code})`,
          amount: fromPaise(toPaise(a.closingDebit) - toPaise(a.closingCredit)),
          sign: "+",
        })),
        sourceTransactions: [],
      };
    case "totalLiabilities":
      return {
        kpiKey,
        title: "Total Liabilities",
        formula: "Accounts Payable + Output GST + Loans + Other Liabilities",
        value: bs.totalLiabilities,
        bounds,
        breakdown: bs.liabilities.map((l) => ({
          label: `${l.name} (${l.code})`,
          amount: fromPaise(toPaise(l.closingCredit) - toPaise(l.closingDebit)),
          sign: "+",
        })),
        sourceTransactions: [],
      };
    case "accountsReceivable":
    case "overdueReceivables": {
      const rows = db
        .prepare(
          `SELECT id, invoice_no as ref, customer_name as party, invoice_date as dt,
                  COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as amt, status
           FROM sales_invoices
           WHERE business_id = ? AND status != 'cancelled'
             AND COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) > 0
             ${kpiKey === "overdueReceivables" ? "AND due_date IS NOT NULL AND due_date != '' AND due_date < ?" : ""}
           ORDER BY invoice_date DESC LIMIT 25`
        )
        .all(...(kpiKey === "overdueReceivables" ? [businessId, todayIso] : [businessId])) as Array<{
        id: string;
        ref: string;
        party: string;
        dt: string;
        amt: number;
        status: string;
      }>;
      return {
        kpiKey,
        title: kpiKey === "overdueReceivables" ? "Overdue Receivables" : "Accounts Receivable",
        formula:
          kpiKey === "overdueReceivables"
            ? "Unpaid Invoice Balances Past Due Date"
            : "Sum of Positive Customer Receivable Balances",
        value: kpiKey === "overdueReceivables" ? summary.overdueReceivables : summary.accountsReceivable,
        bounds,
        breakdown: [
          {
            label: kpiKey === "overdueReceivables" ? "Overdue Receivables" : "Total Customer Receivables",
            amount: kpiKey === "overdueReceivables" ? summary.overdueReceivables : summary.accountsReceivable,
            sign: "=",
          },
        ],
        sourceTransactions: rows.map((r) => ({
          id: r.id,
          category: "sale",
          referenceNo: r.ref,
          partyName: r.party,
          date: r.dt,
          amount: r.amt,
          status: r.status,
        })),
      };
    }
    case "accountsPayable":
    case "overduePayables": {
      const rows = db
        .prepare(
          `SELECT p.id, p.bill_no as ref, p.supplier_name as party, p.bill_date as dt,
                  p.total_amount as orig_amt, COALESCE(p.paid_amount, 0) as paid_amt,
                  COALESCE(p.balance_due, p.total_amount - COALESCE(p.paid_amount, 0)) as amt,
                  p.status,
                  (SELECT GROUP_CONCAT(substr(pp.created_at, 1, 10), ', ')
                   FROM purchase_payments pp
                   WHERE pp.purchase_id = p.id AND pp.business_id = p.business_id) as payment_dates
           FROM purchase_invoices p
           WHERE p.business_id = ? AND p.status != 'cancelled'
             AND COALESCE(p.balance_due, p.total_amount - COALESCE(p.paid_amount, 0)) > 0
             ${kpiKey === "overduePayables" ? "AND p.due_date IS NOT NULL AND p.due_date != '' AND p.due_date < ?" : ""}
           ORDER BY p.bill_date DESC LIMIT 25`
        )
        .all(...(kpiKey === "overduePayables" ? [businessId, todayIso] : [businessId])) as Array<{
        id: string;
        ref: string;
        party: string;
        dt: string;
        orig_amt: number;
        paid_amt: number;
        amt: number;
        status: string;
        payment_dates: string | null;
      }>;
      return {
        kpiKey,
        title: kpiKey === "overduePayables" ? "Overdue Payables" : "Supplier Payables",
        formula:
          kpiKey === "overduePayables"
            ? "Unpaid Supplier Bill Balances Past Due Date"
            : "Total Purchase Bills (−) Payments Made to Suppliers",
        explanation:
          "Money you still owe to suppliers for stock purchased on credit. Click any bill below to inspect full payment history.",
        value: kpiKey === "overduePayables" ? summary.overduePayables : summary.accountsPayable,
        bounds,
        breakdown: [
          {
            label: kpiKey === "overduePayables" ? "Overdue Payables" : "Total Supplier Payables",
            amount: kpiKey === "overduePayables" ? summary.overduePayables : summary.accountsPayable,
            sign: "=",
          },
        ],
        sourceTransactions: rows.map((r) => ({
          id: r.id,
          category: "purchase",
          referenceNo: r.ref,
          partyName: r.party,
          date: r.dt,
          amount: r.amt,
          status: r.status,
          meta: `Bill: ₹${r.orig_amt.toLocaleString("en-IN")} • Paid: ₹${r.paid_amt.toLocaleString("en-IN")} • Remaining: ₹${r.amt.toLocaleString("en-IN")}${r.payment_dates ? ` • Paid on: ${r.payment_dates}` : ""}`,
        })),
      };
    }
    case "expectedSalesValue":
    case "expectedStockProfit": {
      const topProducts = db
        .prepare(
          `SELECT name, stock_qty, cost_price, sale_price,
                  (stock_qty * COALESCE(sale_price, 0)) as exp_sales,
                  (stock_qty * (COALESCE(sale_price, 0) - COALESCE(cost_price, 0))) as exp_profit
           FROM products
           WHERE business_id = ? AND is_active = 1 AND stock_qty > 0
           ORDER BY exp_profit DESC LIMIT 15`
        )
        .all(businessId) as Array<{
        name: string;
        stock_qty: number;
        cost_price: number;
        sale_price: number;
        exp_sales: number;
        exp_profit: number;
      }>;
      const isProfit = kpiKey === "expectedStockProfit";
      return {
        kpiKey,
        title: isProfit ? "Expected Stock Profit" : "Expected Sales Value",
        formula: isProfit
          ? "Expected Sales Value (−) Current Stock Cost Value"
          : "Sum of (Available Stock Qty × Selling Price)",
        explanation: isProfit
          ? "Estimated gross profit you will earn when all remaining unsold stock is sold at current selling prices."
          : "Total money you will collect if all remaining unsold stock is sold at current selling prices.",
        value: isProfit ? summary.expectedStockProfit : summary.expectedSalesValue,
        bounds,
        breakdown: topProducts.map((p) => ({
          label: `${p.name} (${p.stock_qty} × ₹${isProfit ? Math.round((p.sale_price - p.cost_price) * 100) / 100 : p.sale_price})`,
          amount: fromPaise(toPaise(isProfit ? p.exp_profit : p.exp_sales)),
          sign: "+",
        })),
        sourceTransactions: [],
      };
    }
    case "inventoryValuation": {
      const topProducts = db
        .prepare(
          `SELECT name, sku, stock_qty, cost_price, (stock_qty * COALESCE(cost_price, 0)) as val
           FROM products
           WHERE business_id = ? AND is_active = 1
           ORDER BY val DESC LIMIT 15`
        )
        .all(businessId) as Array<{ name: string; sku: string; stock_qty: number; cost_price: number; val: number }>;
      return {
        kpiKey,
        title: "Inventory Valuation",
        formula: "Sum of (Active Stock Quantity × Unit Cost Price)",
        value: summary.inventoryValuation,
        bounds,
        breakdown: topProducts.map((p) => ({
          label: `${p.name} (${p.stock_qty} × ₹${p.cost_price})`,
          amount: fromPaise(toPaise(p.val)),
          sign: "+",
        })),
        sourceTransactions: [],
      };
    }
    case "cashInHand":
    case "bankBalance": {
      const kind = kpiKey === "cashInHand" ? "cash" : "bank";
      const accounts = listCashBankAccounts(businessId).filter((a) => a.account_kind === kind);
      return {
        kpiKey,
        title: kpiKey === "cashInHand" ? "Cash in Hand" : "Bank Balance",
        formula: `Sum of Active ${kind === "cash" ? "Cash" : "Bank"} Account Ledger Balances`,
        value: kpiKey === "cashInHand" ? summary.cashInHand : summary.bankBalance,
        bounds,
        breakdown: accounts.map((a) => ({
          label: String(a.account_name),
          amount: Number(a.current_balance || 0),
          sign: "+",
        })),
        sourceTransactions: [],
      };
    }
    case "outstandingDues":
      return {
        kpiKey,
        title: "Outstanding Dues",
        formula: "Accounts Receivable + Accounts Payable",
        value: summary.outstandingDues,
        bounds,
        breakdown: [
          { label: "Accounts Receivable (To Collect)", amount: summary.accountsReceivable, sign: "+" },
          { label: "Accounts Payable (To Pay)", amount: summary.accountsPayable, sign: "+" },
          { label: "Total Outstanding Dues", amount: summary.outstandingDues, sign: "=" },
        ],
        sourceTransactions: recentSales(),
      };
  }
}
