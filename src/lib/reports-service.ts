import { getDb } from "./db";
import {
  calcPctChange,
  type DateRangePreset,
  resolveDateBounds,
} from "./dashboard-service";
import { roundMoney } from "./sales-calc";

export type ReportKey =
  | "sales_summary"
  | "purchase_summary"
  | "profit_loss"
  | "inventory_valuation"
  | "customer_summary"
  | "supplier_summary"
  | "payment_summary"
  | "expense_summary"
  | "gst_summary";

export interface ReportsOverview {
  totalSales: number;
  salesChangePct: number | null;
  totalPurchases: number;
  purchasesChangePct: number | null;
  grossProfit: number;
  netProfit: number;
  profitChangePct: number | null;
  profitProvisional: boolean;
  totalReceivables: number;
  totalPayables: number;
}

function queryFinancials(businessId: string, start: string, end: string) {
  const db = getDb();
  const s = db
    .prepare(
      `SELECT
         COALESCE(SUM(total_amount - return_amount), 0) as net_sales,
         COALESCE(SUM(subtotal - return_amount), 0) as ex_tax_sales
       FROM sales_invoices
       WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as { net_sales: number; ex_tax_sales: number };

  const p = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount - return_amount), 0) as net_purchases
       FROM purchase_invoices
       WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as { net_purchases: number };

  const cogs = db
    .prepare(
      `SELECT
         COALESCE(SUM(si.quantity * si.cost_price), 0) as total_cogs,
         SUM(CASE WHEN si.cost_price <= 0 THEN 1 ELSE 0 END) as missing_cost
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       WHERE inv.business_id = ? AND inv.status = 'confirmed' AND inv.invoice_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as {
    total_cogs: number;
    missing_cost: number | null;
  };

  const exp = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) as total_exp
       FROM expenses
       WHERE business_id = ? AND expense_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as { total_exp: number };

  const grossProfit = roundMoney(s.ex_tax_sales - cogs.total_cogs);
  const netProfit = roundMoney(grossProfit - exp.total_exp);

  return {
    netSales: roundMoney(s.net_sales),
    exTaxSales: roundMoney(s.ex_tax_sales),
    netPurchases: roundMoney(p.net_purchases),
    cogs: roundMoney(cogs.total_cogs),
    expenses: roundMoney(exp.total_exp),
    grossProfit,
    netProfit,
    profitProvisional: (cogs.missing_cost ?? 0) > 0,
  };
}

export function getReportsOverview(
  businessId: string,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): ReportsOverview {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const cur = queryFinancials(businessId, bounds.start, bounds.end);
  const prev = queryFinancials(businessId, bounds.prevStart, bounds.prevEnd);

  const db = getDb();
  const rec = db
    .prepare(
      "SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as r FROM customers WHERE business_id = ?"
    )
    .get(businessId) as { r: number };
  const pay = db
    .prepare(
      "SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as p FROM suppliers WHERE business_id = ?"
    )
    .get(businessId) as { p: number };

  return {
    totalSales: cur.netSales,
    salesChangePct: calcPctChange(cur.netSales, prev.netSales),
    totalPurchases: cur.netPurchases,
    purchasesChangePct: calcPctChange(cur.netPurchases, prev.netPurchases),
    grossProfit: cur.grossProfit,
    netProfit: cur.netProfit,
    profitChangePct: calcPctChange(cur.netProfit, prev.netProfit),
    profitProvisional: cur.profitProvisional,
    totalReceivables: roundMoney(rec.r ?? 0),
    totalPayables: roundMoney(pay.p ?? 0),
  };
}

export interface ReportResult {
  key: ReportKey;
  title: string;
  description: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  totalsRow: Array<string | number>;
  chartSeries: Array<{ label: string; value: number }>;
  totalCount: number;
  page: number;
  pageSize: number;
}

export function getReportData(
  businessId: string,
  key: ReportKey,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  page = 1,
  pageSize = 20
): ReportResult {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const db = getDb();
  let title = "";
  let description = "";
  let columns: string[] = [];
  let allRows: Array<Array<string | number>> = [];
  let totalsRow: Array<string | number> = [];
  let chartSeries: Array<{ label: string; value: number }> = [];

  switch (key) {
    case "sales_summary": {
      title = "Sales Report";
      description = "Confirmed sales invoices, discounts, tax, and net sales.";
      columns = ["Invoice #", "Date", "Customer", "Subtotal", "GST", "Total", "Status"];
      const rows = db
        .prepare(
          `SELECT invoice_no, invoice_date, customer_name, subtotal, tax_amount, total_amount, payment_status
           FROM sales_invoices
           WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?
           ORDER BY invoice_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<{
        invoice_no: string;
        invoice_date: string;
        customer_name: string;
        subtotal: number;
        tax_amount: number;
        total_amount: number;
        payment_status: string;
      }>;
      allRows = rows.map((r) => [
        r.invoice_no,
        r.invoice_date,
        r.customer_name,
        `₹${r.subtotal.toLocaleString("en-IN")}`,
        `₹${r.tax_amount.toLocaleString("en-IN")}`,
        `₹${r.total_amount.toLocaleString("en-IN")}`,
        r.payment_status,
      ]);
      const sumSub = roundMoney(rows.reduce((a, r) => a + r.subtotal, 0));
      const sumTax = roundMoney(rows.reduce((a, r) => a + r.tax_amount, 0));
      const sumTot = roundMoney(rows.reduce((a, r) => a + r.total_amount, 0));
      totalsRow = [
        "Total",
        `${rows.length} bills`,
        "—",
        `₹${sumSub.toLocaleString("en-IN")}`,
        `₹${sumTax.toLocaleString("en-IN")}`,
        `₹${sumTot.toLocaleString("en-IN")}`,
        "",
      ];

      const daily = db
        .prepare(
          `SELECT invoice_date as label, COALESCE(SUM(total_amount - return_amount), 0) as value
           FROM sales_invoices
           WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?
           GROUP BY invoice_date ORDER BY invoice_date ASC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<{ label: string; value: number }>;
      chartSeries = daily.map((d) => ({ ...d }));
      break;
    }

    case "purchase_summary": {
      title = "Purchase Report";
      description = "Confirmed supplier purchases, tax, and payable balances.";
      columns = ["Bill #", "Date", "Supplier", "Subtotal", "GST", "Total", "Due"];
      const rows = db
        .prepare(
          `SELECT bill_no, bill_date, supplier_name, COALESCE(subtotal, total_amount) as subtotal,
                  COALESCE(tax_amount, 0) as tax_amount, total_amount, COALESCE(balance_due, 0) as balance_due
           FROM purchase_invoices
           WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?
           ORDER BY bill_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<{
        bill_no: string;
        bill_date: string;
        supplier_name: string;
        subtotal: number;
        tax_amount: number;
        total_amount: number;
        balance_due: number;
      }>;
      allRows = rows.map((r) => [
        r.bill_no,
        r.bill_date,
        r.supplier_name,
        `₹${r.subtotal.toLocaleString("en-IN")}`,
        `₹${r.tax_amount.toLocaleString("en-IN")}`,
        `₹${r.total_amount.toLocaleString("en-IN")}`,
        `₹${r.balance_due.toLocaleString("en-IN")}`,
      ]);
      const sumTot = roundMoney(rows.reduce((a, r) => a + r.total_amount, 0));
      const sumDue = roundMoney(rows.reduce((a, r) => a + r.balance_due, 0));
      totalsRow = [
        "Total",
        `${rows.length} bills`,
        "—",
        "—",
        "—",
        `₹${sumTot.toLocaleString("en-IN")}`,
        `₹${sumDue.toLocaleString("en-IN")}`,
      ];
      chartSeries = rows.slice(0, 8).map((r) => ({ label: r.bill_no, value: r.total_amount }));
      break;
    }

    case "profit_loss": {
      title = "Profit & Loss Statement";
      description = "Accounting breakdown: Revenue, COGS, Gross Profit, Expenses, and Net Profit.";
      columns = ["Component", "Amount"];
      const fin = queryFinancials(businessId, bounds.start, bounds.end);
      allRows = [
        ["Net Revenue (Ex-Tax)", `₹${fin.exTaxSales.toLocaleString("en-IN")}`],
        ["Less: Cost of Goods Sold (COGS)", `₹${fin.cogs.toLocaleString("en-IN")}`],
        ["Gross Profit", `₹${fin.grossProfit.toLocaleString("en-IN")}`],
        ["Less: Operating Expenses", `₹${fin.expenses.toLocaleString("en-IN")}`],
      ];
      totalsRow = ["Net Profit", `₹${fin.netProfit.toLocaleString("en-IN")}`];
      chartSeries = [
        { label: "Revenue", value: fin.exTaxSales },
        { label: "COGS", value: fin.cogs },
        { label: "Gross Profit", value: fin.grossProfit },
        { label: "Expenses", value: fin.expenses },
        { label: "Net Profit", value: fin.netProfit },
      ];
      break;
    }

    case "inventory_valuation": {
      title = "Inventory & Stock Valuation";
      description = "Current active stock quantities and cost valuation.";
      columns = ["Product", "SKU", "Category", "Stock", "Cost Price", "Valuation"];
      const rows = db
        .prepare(
          `SELECT name, sku, COALESCE(category, 'General') as category, stock_qty, unit, cost_price
           FROM products
           WHERE business_id = ? AND is_active = 1
           ORDER BY (stock_qty * cost_price) DESC`
        )
        .all(businessId) as Array<{
        name: string;
        sku: string;
        category: string;
        stock_qty: number;
        unit: string;
        cost_price: number;
      }>;
      allRows = rows.map((r) => [
        r.name,
        r.sku,
        r.category,
        `${r.stock_qty} ${r.unit}`,
        `₹${r.cost_price.toLocaleString("en-IN")}`,
        `₹${roundMoney(r.stock_qty * r.cost_price).toLocaleString("en-IN")}`,
      ]);
      const sumVal = roundMoney(
        rows.reduce((a, r) => a + r.stock_qty * r.cost_price, 0)
      );
      totalsRow = ["Total", `${rows.length} SKUs`, "", "", "", `₹${sumVal.toLocaleString("en-IN")}`];
      chartSeries = rows.slice(0, 7).map((r) => ({
        label: r.name,
        value: roundMoney(r.stock_qty * r.cost_price),
      }));
      break;
    }

    case "customer_summary": {
      title = "Customer Sales & Outstanding Report";
      description = "Customer-wise sales, receipts, and outstanding receivables.";
      columns = ["Customer", "Mobile", "Total Sales", "Received", "Outstanding"];
      const rows = db
        .prepare(
          `SELECT c.name, COALESCE(c.phone, '—') as phone, c.balance,
                  COALESCE((SELECT SUM(si.total_amount) FROM sales_invoices si WHERE si.customer_id = c.id AND si.status = 'confirmed'), 0) as sales,
                  COALESCE((SELECT SUM(si.paid_amount) FROM sales_invoices si WHERE si.customer_id = c.id AND si.status = 'confirmed'), 0) as paid
           FROM customers c
           WHERE c.business_id = ?
           ORDER BY sales DESC`
        )
        .all(businessId) as Array<{
        name: string;
        phone: string;
        balance: number;
        sales: number;
        paid: number;
      }>;
      allRows = rows.map((r) => [
        r.name,
        r.phone,
        `₹${r.sales.toLocaleString("en-IN")}`,
        `₹${r.paid.toLocaleString("en-IN")}`,
        `₹${Math.max(0, r.balance).toLocaleString("en-IN")}`,
      ]);
      const sumDue = roundMoney(rows.reduce((a, r) => a + Math.max(0, r.balance), 0));
      totalsRow = ["Total", `${rows.length} customers`, "", "", `₹${sumDue.toLocaleString("en-IN")}`];
      chartSeries = rows.slice(0, 6).map((r) => ({ label: r.name, value: r.sales }));
      break;
    }

    case "supplier_summary": {
      title = "Supplier Purchases & Payables Report";
      description = "Supplier-wise purchases, payments made, and payable balances.";
      columns = ["Supplier", "Mobile", "Total Purchases", "Paid", "Payable"];
      const rows = db
        .prepare(
          `SELECT s.name, COALESCE(s.phone, '—') as phone, s.balance,
                  COALESCE((SELECT SUM(pi.total_amount) FROM purchase_invoices pi WHERE pi.supplier_id = s.id AND pi.status = 'confirmed'), 0) as purchases,
                  COALESCE((SELECT SUM(pi.paid_amount) FROM purchase_invoices pi WHERE pi.supplier_id = s.id AND pi.status = 'confirmed'), 0) as paid
           FROM suppliers s
           WHERE s.business_id = ?
           ORDER BY purchases DESC`
        )
        .all(businessId) as Array<{
        name: string;
        phone: string;
        balance: number;
        purchases: number;
        paid: number;
      }>;
      allRows = rows.map((r) => [
        r.name,
        r.phone,
        `₹${r.purchases.toLocaleString("en-IN")}`,
        `₹${r.paid.toLocaleString("en-IN")}`,
        `₹${Math.max(0, r.balance).toLocaleString("en-IN")}`,
      ]);
      const sumPay = roundMoney(rows.reduce((a, r) => a + Math.max(0, r.balance), 0));
      totalsRow = ["Total", `${rows.length} suppliers`, "", "", `₹${sumPay.toLocaleString("en-IN")}`];
      chartSeries = rows.slice(0, 6).map((r) => ({ label: r.name, value: r.purchases }));
      break;
    }

    case "payment_summary": {
      title = "Payment Collection Report";
      description = "Confirmed customer payments grouped by payment method.";
      columns = ["Method", "Transactions", "Total Collected"];
      const rows = db
        .prepare(
          `SELECT payment_method, COUNT(*) as cnt, COALESCE(SUM(amount), 0) as total
           FROM invoice_payments
           WHERE business_id = ? AND date(created_at) BETWEEN date(?) AND date(?)
           GROUP BY payment_method`
        )
        .all(businessId, bounds.start, bounds.end) as Array<{
        payment_method: string;
        cnt: number;
        total: number;
      }>;
      allRows = rows.map((r) => [
        r.payment_method.toUpperCase(),
        r.cnt,
        `₹${r.total.toLocaleString("en-IN")}`,
      ]);
      const sumCol = roundMoney(rows.reduce((a, r) => a + r.total, 0));
      totalsRow = ["Total", rows.reduce((a, r) => a + r.cnt, 0), `₹${sumCol.toLocaleString("en-IN")}`];
      chartSeries = rows.map((r) => ({ label: r.payment_method.toUpperCase(), value: r.total }));
      break;
    }

    case "expense_summary": {
      title = "Expense Report";
      description = "Recorded business expenses for the selected period.";
      columns = ["Title", "Date", "Amount"];
      const rows = db
        .prepare(
          `SELECT title, expense_date, amount
           FROM expenses
           WHERE business_id = ? AND expense_date BETWEEN ? AND ?
           ORDER BY expense_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<{
        title: string;
        expense_date: string;
        amount: number;
      }>;
      allRows = rows.map((r) => [
        r.title,
        r.expense_date,
        `₹${r.amount.toLocaleString("en-IN")}`,
      ]);
      const sumExp = roundMoney(rows.reduce((a, r) => a + r.amount, 0));
      totalsRow = ["Total", `${rows.length} entries`, `₹${sumExp.toLocaleString("en-IN")}`];
      chartSeries = rows.map((r) => ({ label: r.title, value: r.amount }));
      break;
    }

    case "gst_summary": {
      title = "GST & Tax Management Summary";
      description =
        "Internal management summary of Output GST, Input GST, CGST, SGST, and IGST (not an officially filed return).";
      columns = ["Tax Category", "Taxable Value", "CGST", "SGST", "IGST", "Total Tax"];
      const out = db
        .prepare(
          `SELECT COALESCE(SUM(subtotal - return_amount), 0) as taxable,
                  COALESCE(SUM(cgst_amount), 0) as cgst,
                  COALESCE(SUM(sgst_amount), 0) as sgst,
                  COALESCE(SUM(igst_amount), 0) as igst,
                  COALESCE(SUM(tax_amount), 0) as total
           FROM sales_invoices
           WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?`
        )
        .get(businessId, bounds.start, bounds.end) as {
        taxable: number;
        cgst: number;
        sgst: number;
        igst: number;
        total: number;
      };
      const inp = db
        .prepare(
          `SELECT COALESCE(SUM(subtotal - return_amount), 0) as taxable,
                  COALESCE(SUM(cgst_amount), 0) as cgst,
                  COALESCE(SUM(sgst_amount), 0) as sgst,
                  COALESCE(SUM(igst_amount), 0) as igst,
                  COALESCE(SUM(tax_amount), 0) as total
           FROM purchase_invoices
           WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?`
        )
        .get(businessId, bounds.start, bounds.end) as {
        taxable: number;
        cgst: number;
        sgst: number;
        igst: number;
        total: number;
      };
      allRows = [
        [
          "Output GST (Sales)",
          `₹${roundMoney(out.taxable).toLocaleString("en-IN")}`,
          `₹${roundMoney(out.cgst).toLocaleString("en-IN")}`,
          `₹${roundMoney(out.sgst).toLocaleString("en-IN")}`,
          `₹${roundMoney(out.igst).toLocaleString("en-IN")}`,
          `₹${roundMoney(out.total).toLocaleString("en-IN")}`,
        ],
        [
          "Input GST (Purchases)",
          `₹${roundMoney(inp.taxable).toLocaleString("en-IN")}`,
          `₹${roundMoney(inp.cgst).toLocaleString("en-IN")}`,
          `₹${roundMoney(inp.sgst).toLocaleString("en-IN")}`,
          `₹${roundMoney(inp.igst).toLocaleString("en-IN")}`,
          `₹${roundMoney(inp.total).toLocaleString("en-IN")}`,
        ],
      ];
      const netTax = roundMoney(out.total - inp.total);
      totalsRow = [
        "Net Tax Position (Output - Input)",
        "—",
        "—",
        "—",
        "—",
        `₹${netTax.toLocaleString("en-IN")}`,
      ];
      chartSeries = [
        { label: "Output GST", value: roundMoney(out.total) },
        { label: "Input GST", value: roundMoney(inp.total) },
      ];
      break;
    }
  }

  const totalCount = allRows.length;
  const safeSize = Math.min(100, Math.max(1, pageSize));
  const totalPages = Math.max(1, Math.ceil(totalCount / safeSize));
  const safePage = Math.min(totalPages, Math.max(1, page));
  const pagedRows = allRows.slice((safePage - 1) * safeSize, safePage * safeSize);

  return {
    key,
    title,
    description,
    columns,
    rows: pagedRows,
    totalsRow,
    chartSeries,
    totalCount,
    page: safePage,
    pageSize: safeSize,
  };
}
