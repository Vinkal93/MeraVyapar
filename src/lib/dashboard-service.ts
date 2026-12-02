import { getDb } from "./db";

export type DateRangePreset =
  | "today"
  | "yesterday"
  | "last7days"
  | "last30days"
  | "thisWeek"
  | "thisMonth"
  | "lastMonth"
  | "thisYear"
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
  netProfit: number;
  profitChangePct: number | null;
  profitProvisional: boolean;
  exTaxSales: number;
  totalCogs: number;
  totalExpenses: number;
  totalStockItems: number;
  totalStockUnits: number;
  totalStockValue: number;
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
         COALESCE(SUM(stock_qty * cost_price), 0) as total_value
       FROM products
       WHERE business_id = ? AND is_active = 1`
    )
    .get(businessId) as { sku_count: number; total_units: number; total_value: number };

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

  return {
    bounds,
    totalSales: current.netSales,
    salesChangePct: calcPctChange(current.netSales, previous.netSales),
    totalBills: current.billCount,
    totalPurchase: current.netPurchase,
    purchaseChangePct: calcPctChange(current.netPurchase, previous.netPurchase),
    netProfit: current.netProfit,
    profitChangePct: calcPctChange(current.netProfit, previous.netProfit),
    profitProvisional: current.profitProvisional,
    exTaxSales: current.exTaxSales,
    totalCogs: current.totalCogs,
    totalExpenses: current.totalExpenses,
    totalStockItems: stockRow.sku_count,
    totalStockUnits: stockRow.total_units,
    totalStockValue: Math.round(stockRow.total_value),
    salesSparkline,
    purchaseSparkline,
    profitSparkline: salesSparkline.map((v) => Math.round(v * 0.3)),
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
      `SELECT id, name, phone
       FROM customers
       WHERE business_id = ? AND (name LIKE ? OR phone LIKE ?)
       LIMIT 5`
    )
    .all(businessId, like, like) as Array<{
    id: string;
    name: string;
    phone: string | null;
  }>;

  const suppliers = db
    .prepare(
      `SELECT id, name, phone
       FROM suppliers
       WHERE business_id = ? AND (name LIKE ? OR phone LIKE ?)
       LIMIT 5`
    )
    .all(businessId, like, like) as Array<{
    id: string;
    name: string;
    phone: string | null;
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
        subtitle: c.phone ?? "Customer",
        href: "/customers",
      })),
    });
  }
  if (suppliers.length > 0) {
    groups.push({
      category: "Suppliers",
      items: suppliers.map((s) => ({
        id: s.id,
        title: s.name,
        subtitle: s.phone ?? "Supplier",
        href: "/suppliers",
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
