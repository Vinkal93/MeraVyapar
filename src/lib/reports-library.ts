import crypto from "node:crypto";
import { getDb } from "./db";
import { fromPaise, toPaise } from "./accounting-engine";
import {
  getBalanceSheet,
  getCashFlowStatement,
  getDayBook,
  getProfitAndLoss,
  getTrialBalance,
  listCashBankAccounts,
} from "./accounting-service";
import { type DateRangePreset, resolveDateBounds } from "./dashboard-service";
import { roundMoney } from "./sales-calc";

export type ReportCategory =
  | "general"
  | "financial"
  | "receivable"
  | "payable"
  | "item"
  | "statutory";

export interface ReportLibraryMeta {
  key: string;
  category: ReportCategory;
  title: string;
  description: string;
  financialOnly?: boolean;
}

export const REPORT_LIBRARY: ReportLibraryMeta[] = [
  // GENERAL
  { key: "sales_summary_invoice", category: "general", title: "Sales Summary — Invoice Wise", description: "Confirmed invoices with taxable value, GST, paid & pending." },
  { key: "sales_register", category: "general", title: "Sales Register", description: "Complete chronological sales register with party & tax split." },
  { key: "sales_summary_order", category: "general", title: "Sales Summary — Order Wise", description: "Quotations & order-level sales pipeline summary." },
  { key: "sales_order_item_wise", category: "general", title: "Sales Order Item Wise", description: "Quotation & order line items with quantities and rates." },
  { key: "sales_order_conversion", category: "general", title: "Sales Order Conversion Report", description: "Quotation to invoice conversion rate & realized value." },
  { key: "sales_return_summary", category: "general", title: "Sales Return Summary", description: "Credit notes & returned sales invoices in period." },
  { key: "sales_return_item_wise", category: "general", title: "Sales Return Item Wise", description: "Item-level returned quantities, condition & refund totals." },
  { key: "purchase_summary_lib", category: "general", title: "Purchase Summary", description: "Supplier bills with subtotal, GST, paid & balance due." },
  { key: "purchase_register", category: "general", title: "Purchase Register", description: "Chronological purchase bills & input tax register." },
  { key: "purchase_return_summary", category: "general", title: "Purchase Return Summary", description: "Debit notes & returned supplier items." },
  { key: "expense_report", category: "general", title: "Expense Report", description: "Business operating & indirect expenses." },
  { key: "income_report", category: "general", title: "Income Report", description: "Direct & indirect income receipts." },
  { key: "transaction_register", category: "general", title: "Transaction Register", description: "Unified chronological log of all business transactions." },

  // FINANCIAL
  { key: "trial_balance", category: "financial", title: "Trial Balance", description: "Opening, period & closing debits/credits for all ledgers.", financialOnly: true },
  { key: "balance_sheet", category: "financial", title: "Balance Sheet", description: "Assets, Liabilities & Capital (Assets = Liabilities + Equity).", financialOnly: true },
  { key: "trading_account", category: "financial", title: "Trading Account", description: "Net Sales, Purchases, COGS & Gross Profit.", financialOnly: true },
  { key: "profit_loss_lib", category: "financial", title: "Profit & Loss", description: "CA-grade Income, COGS, Expenses & Net Profit.", financialOnly: true },
  { key: "general_ledger", category: "financial", title: "General Ledger", description: "All posted ledger accounts with period movements.", financialOnly: true },
  { key: "all_party_report", category: "financial", title: "All Party Report", description: "Combined Customer Receivable & Supplier Payable balances.", financialOnly: true },
  { key: "day_book_lib", category: "financial", title: "Day Book", description: "Chronological posted vouchers with Debit/Credit totals.", financialOnly: true },
  { key: "invoice_wise_pl", category: "financial", title: "Invoice Wise Profit & Loss", description: "Ex-tax revenue vs COGS & margin per sales invoice.", financialOnly: true },
  { key: "cash_flow_lib", category: "financial", title: "Cash Flow Statement", description: "Operating, Investing & Financing cash movements.", financialOnly: true },
  { key: "account_ledger", category: "financial", title: "Account Ledger", description: "Ledger-wise closing debit/credit balances.", financialOnly: true },
  { key: "cash_bank_book", category: "financial", title: "Cash and Bank Book", description: "Active Cash-in-Hand & Bank account balances.", financialOnly: true },
  { key: "journal_register", category: "financial", title: "Journal Register", description: "All posted journal & adjustment vouchers.", financialOnly: true },
  { key: "expense_summary_lib", category: "financial", title: "Expense Summary", description: "Category-grouped business expenses.", financialOnly: true },

  // RECEIVABLE
  { key: "invoice_wise_receivables", category: "receivable", title: "Invoice Wise Receivables", description: "Unpaid & partially paid customer sales invoices." },
  { key: "customer_wise_receivables", category: "receivable", title: "Customer Wise Receivables", description: "Customer-level total billed, collected & balance due." },
  { key: "customer_and_invoice_wise", category: "receivable", title: "Customer and Invoice Wise", description: "Customer outstanding grouped by open invoice." },
  { key: "customer_outstanding", category: "receivable", title: "Customer Outstanding", description: "Customers with positive receivable balance." },
  { key: "receivable_ageing_detail", category: "receivable", title: "Receivable Ageing Detail", description: "0-30, 31-60, 61-90 & 90+ days ageing buckets." },
  { key: "payment_received", category: "receivable", title: "Payment Received", description: "Customer receipts by method, account & date." },
  { key: "customer_wise_pending_invoice", category: "receivable", title: "Customer Wise Pending Invoice", description: "Open customer bills awaiting settlement." },
  { key: "overdue_customer_report", category: "receivable", title: "Overdue Customer Report", description: "Invoices past due date with overdue days." },
  { key: "customer_advance_report", category: "receivable", title: "Customer Advance Report", description: "Customers with negative/advance credit balances." },

  // PAYABLE
  { key: "bill_wise_payables", category: "payable", title: "Bill Wise Payables", description: "Unpaid & partially paid supplier purchase bills." },
  { key: "supplier_wise_payables", category: "payable", title: "Supplier Wise Payables", description: "Supplier-level billed, paid & balance payable." },
  { key: "supplier_outstanding", category: "payable", title: "Supplier Outstanding", description: "Suppliers with positive payable balance." },
  { key: "payable_ageing_detail", category: "payable", title: "Payable Ageing Detail", description: "0-30, 31-60, 61-90 & 90+ days supplier payable ageing." },
  { key: "payment_made", category: "payable", title: "Payment Made", description: "Supplier payments by method & source account." },
  { key: "supplier_wise_pending_bills", category: "payable", title: "Supplier Wise Pending Bills", description: "Open supplier bills awaiting payment." },
  { key: "overdue_supplier_report", category: "payable", title: "Overdue Supplier Report", description: "Supplier bills past due date." },
  { key: "supplier_advance_report", category: "payable", title: "Supplier Advance Report", description: "Suppliers with advance debit balances." },

  // ITEM
  { key: "stock_summary", category: "item", title: "Stock Summary", description: "Active products with current stock, unit & prices." },
  { key: "stock_valuation_lib", category: "item", title: "Stock Valuation", description: "Quantity on hand × unit cost valuation." },
  { key: "item_movement", category: "item", title: "Item Movement", description: "Stock movement log (purchases, sales, adjustments)." },
  { key: "stock_ledger", category: "item", title: "Stock Ledger", description: "Product-wise inflow, outflow & closing stock." },
  { key: "low_stock_report", category: "item", title: "Low Stock Report", description: "Items at or below reorder threshold." },
  { key: "out_of_stock_report", category: "item", title: "Out of Stock Report", description: "Active items with zero available stock." },
  { key: "stock_ageing", category: "item", title: "Stock Ageing", description: "Inventory days since last movement." },
  { key: "fast_moving_items", category: "item", title: "Fast Moving Items", description: "Top-selling items ranked by quantity sold." },
  { key: "slow_moving_items", category: "item", title: "Slow Moving Items", description: "Low-velocity items with stock on hand." },
  { key: "non_moving_items", category: "item", title: "Non Moving Items", description: "Items with zero sales in the selected period." },
  { key: "item_profitability", category: "item", title: "Item Profitability", description: "Revenue, COGS & gross margin per item." },
  { key: "purchase_rate_comparison", category: "item", title: "Purchase Rate Comparison", description: "Min, max & average purchase rate per product." },
  { key: "sales_rate_comparison", category: "item", title: "Sales Rate Comparison", description: "Min, max & average selling rate per product." },

  // STATUTORY
  { key: "gst_sales_register", category: "statutory", title: "GST Sales Register", description: "Internal GST output tax register (CGST/SGST/IGST)." },
  { key: "gst_purchase_register", category: "statutory", title: "GST Purchase Register", description: "Internal GST input tax register (ITC eligible)." },
  { key: "gstr1_support", category: "statutory", title: "GSTR-1 Support Report", description: "Internal B2B/B2C outward supplies summary (not an official portal filing)." },
  { key: "gstr3b_support", category: "statutory", title: "GSTR-3B Support Report", description: "Internal Outward Tax vs Input Tax Credit summary (not an official filing)." },
  { key: "itc_summary", category: "statutory", title: "Input Tax Credit Summary", description: "Input CGST/SGST/IGST from confirmed purchases." },
  { key: "output_tax_summary", category: "statutory", title: "Output Tax Summary", description: "Output CGST/SGST/IGST from confirmed sales." },
  { key: "hsn_summary", category: "statutory", title: "HSN Summary", description: "HSN-wise quantity, taxable value & GST totals." },
  { key: "tax_liability_report", category: "statutory", title: "Tax Liability Report", description: "Net GST payable = Output Tax - Input Tax Credit." },
];

export interface UniversalReportResponse {
  key: string;
  title: string;
  category: ReportCategory;
  bounds: { start: string; end: string; label: string };
  generatedAt: string;
  disclaimer?: string;
  summaryCards: Array<{ label: string; value: string; numericValue?: number }>;
  columns: Array<{ key: string; label: string; align?: "left" | "right"; isCurrency?: boolean }>;
  rows: Array<Record<string, string | number>>;
  totalsRow?: Record<string, string | number>;
  totalCount: number;
  page: number;
  pageSize: number;
}

function paginateRows<T>(rows: T[], page: number, pageSize: number) {
  const safePage = Math.max(1, page);
  const safeSize = Math.min(500, Math.max(10, pageSize));
  return {
    totalCount: rows.length,
    page: safePage,
    pageSize: safeSize,
    sliced: rows.slice((safePage - 1) * safeSize, safePage * safeSize),
  };
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(fromIso).getTime();
  const b = new Date(toIso).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.floor((b - a) / 86400000));
}

export function runUniversalLibraryReport(
  businessId: string,
  reportKey: string,
  preset: DateRangePreset = "thisMonth",
  customStart?: string,
  customEnd?: string,
  page = 1,
  pageSize = 25
): UniversalReportResponse {
  const db = getDb();
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const meta = REPORT_LIBRARY.find((r) => r.key === reportKey) || REPORT_LIBRARY[0];
  const todayIso = new Date().toISOString().slice(0, 10);
  const generatedAt = new Date().toISOString();

  let columns: UniversalReportResponse["columns"] = [];
  let allRows: Array<Record<string, string | number>> = [];
  let summaryCards: UniversalReportResponse["summaryCards"] = [];
  let totalsRow: Record<string, string | number> | undefined;
  let disclaimer: string | undefined;

  if (meta.category === "statutory") {
    disclaimer = "Internal ERP compliance summary based on recorded invoices & configured tax rates. Not an official GST portal filing.";
  }

  switch (meta.key) {
    case "sales_summary_invoice":
    case "sales_register": {
      const rows = db
        .prepare(
          `SELECT invoice_date, invoice_no, customer_name, subtotal, discount_amount, tax_amount, total_amount, paid_amount,
                  COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as balance_due,
                  COALESCE(payment_status, status) as pay_status
           FROM sales_invoices
           WHERE business_id = ? AND status != 'cancelled' AND invoice_date BETWEEN ? AND ?
           ORDER BY invoice_date DESC, created_at DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "invoiceNo", label: "Invoice #" },
        { key: "customer", label: "Customer" },
        { key: "subtotal", label: "Taxable", align: "right", isCurrency: true },
        { key: "tax", label: "GST", align: "right", isCurrency: true },
        { key: "total", label: "Total", align: "right", isCurrency: true },
        { key: "paid", label: "Paid", align: "right", isCurrency: true },
        { key: "pending", label: "Pending", align: "right", isCurrency: true },
        { key: "status", label: "Status" },
      ];
      allRows = rows.map((r) => ({
        date: String(r.invoice_date),
        invoiceNo: String(r.invoice_no),
        customer: String(r.customer_name),
        subtotal: roundMoney(Number(r.subtotal || 0)),
        tax: roundMoney(Number(r.tax_amount || 0)),
        total: roundMoney(Number(r.total_amount || 0)),
        paid: roundMoney(Number(r.paid_amount || 0)),
        pending: roundMoney(Number(r.balance_due || 0)),
        status: String(r.pay_status).toUpperCase(),
      }));
      const sumTotal = roundMoney(allRows.reduce((s, r) => s + Number(r.total), 0));
      const sumTax = roundMoney(allRows.reduce((s, r) => s + Number(r.tax), 0));
      const sumPending = roundMoney(allRows.reduce((s, r) => s + Number(r.pending), 0));
      summaryCards = [
        { label: "Invoices", value: String(allRows.length), numericValue: allRows.length },
        { label: "Total Sales", value: `₹${sumTotal.toLocaleString("en-IN")}`, numericValue: sumTotal },
        { label: "Total GST", value: `₹${sumTax.toLocaleString("en-IN")}`, numericValue: sumTax },
        { label: "Pending", value: `₹${sumPending.toLocaleString("en-IN")}`, numericValue: sumPending },
      ];
      totalsRow = { date: "TOTAL", invoiceNo: "", customer: `${allRows.length} bills`, subtotal: roundMoney(allRows.reduce((s, r) => s + Number(r.subtotal), 0)), tax: sumTax, total: sumTotal, paid: roundMoney(allRows.reduce((s, r) => s + Number(r.paid), 0)), pending: sumPending, status: "" };
      break;
    }

    case "sales_summary_order":
    case "sales_order_conversion": {
      const rows = db
        .prepare(
          `SELECT quotation_date, quotation_no, customer_name, status, total_amount, COALESCE(converted_invoice_no, '—') as inv_no
           FROM sales_quotations
           WHERE business_id = ? AND quotation_date BETWEEN ? AND ?
           ORDER BY quotation_date DESC, created_at DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "quotationNo", label: "Quotation #" },
        { key: "customer", label: "Customer" },
        { key: "status", label: "Status" },
        { key: "amount", label: "Amount", align: "right", isCurrency: true },
        { key: "convertedInvoice", label: "Converted Invoice" },
      ];
      allRows = rows.map((r) => ({
        date: String(r.quotation_date),
        quotationNo: String(r.quotation_no),
        customer: String(r.customer_name),
        status: String(r.status).toUpperCase(),
        amount: roundMoney(Number(r.total_amount || 0)),
        convertedInvoice: String(r.inv_no),
      }));
      const converted = allRows.filter((r) => r.status === "CONVERTED").length;
      const totalVal = roundMoney(allRows.reduce((s, r) => s + Number(r.amount), 0));
      summaryCards = [
        { label: "Total Quotations", value: String(allRows.length) },
        { label: "Converted", value: String(converted) },
        { label: "Conversion %", value: `${allRows.length ? Math.round((converted / allRows.length) * 100) : 0}%` },
        { label: "Quoted Value", value: `₹${totalVal.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "sales_order_item_wise": {
      const rows = db
        .prepare(
          `SELECT q.quotation_date, q.quotation_no, q.customer_name, qi.product_name, qi.quantity, qi.unit, qi.unit_price, qi.line_total
           FROM sales_quotation_items qi
           JOIN sales_quotations q ON q.id = qi.quotation_id
           WHERE q.business_id = ? AND q.quotation_date BETWEEN ? AND ?
           ORDER BY q.quotation_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "quotationNo", label: "Quotation #" },
        { key: "customer", label: "Customer" },
        { key: "item", label: "Item" },
        { key: "qty", label: "Qty", align: "right" },
        { key: "rate", label: "Rate", align: "right", isCurrency: true },
        { key: "total", label: "Total", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        date: String(r.quotation_date),
        quotationNo: String(r.quotation_no),
        customer: String(r.customer_name),
        item: String(r.product_name),
        qty: `${Number(r.quantity)} ${String(r.unit || "")}`,
        rate: roundMoney(Number(r.unit_price || 0)),
        total: roundMoney(Number(r.line_total || 0)),
      }));
      break;
    }

    case "sales_return_summary":
    case "sales_return_item_wise": {
      const rows = db
        .prepare(
          `SELECT substr(sr.created_at, 1, 10) as ret_date, si.invoice_no, si.customer_name, sr.product_name, sr.quantity, sr.condition, sr.refund_amount
           FROM sales_returns sr
           JOIN sales_invoices si ON si.id = sr.invoice_id
           WHERE sr.business_id = ? AND substr(sr.created_at, 1, 10) BETWEEN ? AND ?
           ORDER BY sr.created_at DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "invoiceNo", label: "Invoice #" },
        { key: "customer", label: "Customer" },
        { key: "product", label: "Product" },
        { key: "qty", label: "Qty", align: "right" },
        { key: "condition", label: "Condition" },
        { key: "refund", label: "Refund Amount", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        date: String(r.ret_date),
        invoiceNo: String(r.invoice_no),
        customer: String(r.customer_name),
        product: String(r.product_name),
        qty: Number(r.quantity || 0),
        condition: String(r.condition || "sellable"),
        refund: roundMoney(Number(r.refund_amount || 0)),
      }));
      const totalRefund = roundMoney(allRows.reduce((s, r) => s + Number(r.refund), 0));
      summaryCards = [
        { label: "Returns", value: String(allRows.length) },
        { label: "Total Refunded", value: `₹${totalRefund.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "purchase_summary_lib":
    case "purchase_register": {
      const rows = db
        .prepare(
          `SELECT bill_date, bill_no, supplier_name, subtotal, tax_amount, total_amount, paid_amount,
                  COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as balance_due,
                  COALESCE(payment_status, status) as pay_status
           FROM purchase_invoices
           WHERE business_id = ? AND status != 'cancelled' AND bill_date BETWEEN ? AND ?
           ORDER BY bill_date DESC, created_at DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Bill Date" },
        { key: "billNo", label: "Bill #" },
        { key: "supplier", label: "Supplier" },
        { key: "subtotal", label: "Taxable", align: "right", isCurrency: true },
        { key: "tax", label: "Input GST", align: "right", isCurrency: true },
        { key: "total", label: "Total", align: "right", isCurrency: true },
        { key: "paid", label: "Paid", align: "right", isCurrency: true },
        { key: "pending", label: "Pending", align: "right", isCurrency: true },
        { key: "status", label: "Status" },
      ];
      allRows = rows.map((r) => ({
        date: String(r.bill_date),
        billNo: String(r.bill_no),
        supplier: String(r.supplier_name),
        subtotal: roundMoney(Number(r.subtotal || 0)),
        tax: roundMoney(Number(r.tax_amount || 0)),
        total: roundMoney(Number(r.total_amount || 0)),
        paid: roundMoney(Number(r.paid_amount || 0)),
        pending: roundMoney(Number(r.balance_due || 0)),
        status: String(r.pay_status).toUpperCase(),
      }));
      const sumTotal = roundMoney(allRows.reduce((s, r) => s + Number(r.total), 0));
      const sumPending = roundMoney(allRows.reduce((s, r) => s + Number(r.pending), 0));
      summaryCards = [
        { label: "Bills", value: String(allRows.length) },
        { label: "Total Purchase", value: `₹${sumTotal.toLocaleString("en-IN")}` },
        { label: "Payable Due", value: `₹${sumPending.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "purchase_return_summary": {
      const rows = db
        .prepare(
          `SELECT substr(pr.created_at, 1, 10) as ret_date, pi.bill_no, pi.supplier_name, pr.product_name, pr.quantity, pr.refund_amount
           FROM purchase_returns pr
           JOIN purchase_invoices pi ON pi.id = pr.purchase_id
           WHERE pr.business_id = ? AND substr(pr.created_at, 1, 10) BETWEEN ? AND ?
           ORDER BY pr.created_at DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "billNo", label: "Bill #" },
        { key: "supplier", label: "Supplier" },
        { key: "product", label: "Product" },
        { key: "qty", label: "Qty", align: "right" },
        { key: "refund", label: "Credit Value", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        date: String(r.ret_date),
        billNo: String(r.bill_no),
        supplier: String(r.supplier_name),
        product: String(r.product_name),
        qty: Number(r.quantity || 0),
        refund: roundMoney(Number(r.refund_amount || 0)),
      }));
      break;
    }

    case "expense_report":
    case "expense_summary_lib": {
      const rows = db
        .prepare(
          `SELECT expense_date, category, title, payment_method, amount
           FROM expenses
           WHERE business_id = ? AND expense_date BETWEEN ? AND ?
           ORDER BY expense_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "category", label: "Category" },
        { key: "title", label: "Title" },
        { key: "method", label: "Method" },
        { key: "amount", label: "Amount", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        date: String(r.expense_date),
        category: String(r.category || "General"),
        title: String(r.title || ""),
        method: String(r.payment_method || "cash"),
        amount: roundMoney(Number(r.amount || 0)),
      }));
      const totalExp = roundMoney(allRows.reduce((s, r) => s + Number(r.amount), 0));
      summaryCards = [
        { label: "Expense Entries", value: String(allRows.length) },
        { label: "Total Expenses", value: `₹${totalExp.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "income_report": {
      const pl = getProfitAndLoss(businessId, bounds.start, bounds.end);
      columns = [
        { key: "ledger", label: "Income Ledger" },
        { key: "code", label: "Code" },
        { key: "amount", label: "Net Credit", align: "right", isCurrency: true },
      ];
      allRows = pl.incomeLedgers.map((l) => ({
        ledger: l.name,
        code: l.code,
        amount: roundMoney(l.closingCredit - l.closingDebit),
      }));
      summaryCards = [
        { label: "Net Sales", value: `₹${pl.netSales.toLocaleString("en-IN")}` },
        { label: "Other Income", value: `₹${pl.operatingIncome.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "trial_balance":
    case "general_ledger":
    case "account_ledger": {
      const tb = getTrialBalance(businessId, bounds.start, bounds.end);
      columns = [
        { key: "code", label: "Code" },
        { key: "name", label: "Ledger Name" },
        { key: "group", label: "Group" },
        { key: "periodDr", label: "Period Dr", align: "right", isCurrency: true },
        { key: "periodCr", label: "Period Cr", align: "right", isCurrency: true },
        { key: "closingDr", label: "Closing Dr", align: "right", isCurrency: true },
        { key: "closingCr", label: "Closing Cr", align: "right", isCurrency: true },
      ];
      allRows = tb.rows.map((r) => ({
        code: r.code,
        name: r.name,
        group: r.groupName,
        periodDr: r.periodDebit,
        periodCr: r.periodCredit,
        closingDr: r.closingDebit,
        closingCr: r.closingCredit,
      }));
      summaryCards = [
        { label: "Total Closing Dr", value: `₹${tb.totalClosingDebit.toLocaleString("en-IN")}` },
        { label: "Total Closing Cr", value: `₹${tb.totalClosingCredit.toLocaleString("en-IN")}` },
        { label: "Status", value: tb.isBalanced ? "Balanced" : "Mismatch" },
      ];
      break;
    }

    case "balance_sheet": {
      const bs = getBalanceSheet(businessId);
      columns = [
        { key: "section", label: "Section" },
        { key: "account", label: "Account" },
        { key: "amount", label: "Closing Balance", align: "right", isCurrency: true },
      ];
      allRows = [
        ...bs.assets.map((a) => ({
          section: "Asset",
          account: a.name,
          amount: fromPaise(toPaise(a.closingDebit) - toPaise(a.closingCredit)),
        })),
        ...bs.liabilities.map((l) => ({
          section: "Liability",
          account: l.name,
          amount: fromPaise(toPaise(l.closingCredit) - toPaise(l.closingDebit)),
        })),
        ...bs.capital.map((c) => ({
          section: "Capital / Equity",
          account: c.name,
          amount: fromPaise(toPaise(c.closingCredit) - toPaise(c.closingDebit)),
        })),
        { section: "Equity", account: "Retained Earnings (Net Profit)", amount: bs.retainedEarnings },
      ];
      summaryCards = [
        { label: "Total Assets", value: `₹${bs.totalAssets.toLocaleString("en-IN")}` },
        { label: "Total Liabilities", value: `₹${bs.totalLiabilities.toLocaleString("en-IN")}` },
        { label: "Total Equity", value: `₹${bs.totalEquity.toLocaleString("en-IN")}` },
        { label: "Equation", value: bs.isBalanced ? "Assets = L + E" : "Unbalanced" },
      ];
      break;
    }

    case "trading_account":
    case "profit_loss_lib": {
      const pl = getProfitAndLoss(businessId, bounds.start, bounds.end);
      columns = [
        { key: "particular", label: "Particulars" },
        { key: "amount", label: "Amount", align: "right", isCurrency: true },
      ];
      allRows = [
        { particular: "Gross Sales", amount: pl.grossSales },
        { particular: "Less: Sales Discounts", amount: -pl.salesDiscounts },
        { particular: "Less: Sales Returns", amount: -pl.salesReturns },
        { particular: "Net Sales (Ex-GST)", amount: pl.netSales },
        { particular: "Less: Cost of Goods Sold (COGS)", amount: -pl.cogs },
        { particular: "Gross Profit", amount: pl.grossProfit },
        { particular: "Add: Operating / Other Income", amount: pl.operatingIncome },
        { particular: "Less: Operating Expenses", amount: -pl.operatingExpenses },
        { particular: "Net Profit", amount: pl.netProfit },
      ];
      summaryCards = [
        { label: "Net Sales", value: `₹${pl.netSales.toLocaleString("en-IN")}` },
        { label: "COGS", value: `₹${pl.cogs.toLocaleString("en-IN")}` },
        { label: "Gross Profit", value: `₹${pl.grossProfit.toLocaleString("en-IN")}` },
        { label: "Net Profit", value: `₹${pl.netProfit.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "day_book_lib":
    case "journal_register":
    case "transaction_register": {
      const dbk = getDayBook(businessId, {
        startDate: bounds.start,
        endDate: bounds.end,
        voucherType: meta.key === "journal_register" ? "journal" : "all",
        page: 1,
        pageSize: 200,
      });
      columns = [
        { key: "date", label: "Date" },
        { key: "voucherNo", label: "Voucher #" },
        { key: "type", label: "Type" },
        { key: "narration", label: "Narration" },
        { key: "debit", label: "Debit", align: "right", isCurrency: true },
        { key: "credit", label: "Credit", align: "right", isCurrency: true },
      ];
      allRows = dbk.vouchers.map((v) => ({
        date: v.voucherDate,
        voucherNo: v.voucherNo,
        type: v.voucherType.toUpperCase(),
        narration: v.narration,
        debit: v.totalDebit,
        credit: v.totalCredit,
      }));
      summaryCards = [
        { label: "Opening Cash/Bank", value: `₹${dbk.openingBalance.toLocaleString("en-IN")}` },
        { label: "Total Debit", value: `₹${dbk.totalDebit.toLocaleString("en-IN")}` },
        { label: "Total Credit", value: `₹${dbk.totalCredit.toLocaleString("en-IN")}` },
        { label: "Closing Cash/Bank", value: `₹${dbk.closingBalance.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "invoice_wise_pl": {
      const rows = db
        .prepare(
          `SELECT inv.invoice_date, inv.invoice_no, inv.customer_name,
                  (inv.subtotal - inv.discount_amount - inv.return_amount) as net_rev,
                  COALESCE(SUM(si.quantity * COALESCE(p.cost_price, 0)), 0) as cogs
           FROM sales_invoices inv
           LEFT JOIN sales_items si ON si.invoice_id = inv.id
           LEFT JOIN products p ON p.id = si.product_id
           WHERE inv.business_id = ? AND inv.status != 'cancelled' AND inv.invoice_date BETWEEN ? AND ?
           GROUP BY inv.id
           ORDER BY inv.invoice_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "invoiceNo", label: "Invoice #" },
        { key: "customer", label: "Customer" },
        { key: "revenue", label: "Ex-Tax Revenue", align: "right", isCurrency: true },
        { key: "cogs", label: "COGS", align: "right", isCurrency: true },
        { key: "profit", label: "Gross Profit", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => {
        const rev = roundMoney(Number(r.net_rev || 0));
        const c = roundMoney(Number(r.cogs || 0));
        return {
          date: String(r.invoice_date),
          invoiceNo: String(r.invoice_no),
          customer: String(r.customer_name),
          revenue: rev,
          cogs: c,
          profit: roundMoney(rev - c),
        };
      });
      break;
    }

    case "cash_flow_lib": {
      const cf = getCashFlowStatement(businessId, bounds.start, bounds.end);
      columns = [
        { key: "activity", label: "Cash Flow Activity" },
        { key: "amount", label: "Net Cash Flow", align: "right", isCurrency: true },
      ];
      allRows = [
        { activity: "Operating Activities", amount: cf.operating },
        { activity: "Investing Activities", amount: cf.investing },
        { activity: "Financing Activities", amount: cf.financing },
        { activity: "Net Cash Flow", amount: cf.netCashFlow },
      ];
      summaryCards = [{ label: "Net Cash Flow", value: `₹${cf.netCashFlow.toLocaleString("en-IN")}` }];
      break;
    }

    case "cash_bank_book": {
      const cb = listCashBankAccounts(businessId);
      columns = [
        { key: "name", label: "Account Name" },
        { key: "kind", label: "Type" },
        { key: "opening", label: "Opening", align: "right", isCurrency: true },
        { key: "current", label: "Current Balance", align: "right", isCurrency: true },
      ];
      allRows = cb.map((a) => ({
        name: String(a.account_name),
        kind: String(a.account_kind).toUpperCase(),
        opening: roundMoney(Number(a.opening_balance || 0)),
        current: roundMoney(Number(a.current_balance || 0)),
      }));
      break;
    }

    case "all_party_report": {
      const custs = db
        .prepare("SELECT name, phone, balance FROM customers WHERE business_id = ?")
        .all(businessId) as Array<{ name: string; phone: string | null; balance: number }>;
      const sups = db
        .prepare("SELECT name, phone, balance FROM suppliers WHERE business_id = ?")
        .all(businessId) as Array<{ name: string; phone: string | null; balance: number }>;
      columns = [
        { key: "type", label: "Party Type" },
        { key: "name", label: "Party Name" },
        { key: "phone", label: "Phone" },
        { key: "balance", label: "Net Balance", align: "right", isCurrency: true },
      ];
      allRows = [
        ...custs.map((c) => ({ type: "Customer (Receivable)", name: c.name, phone: c.phone || "—", balance: roundMoney(Number(c.balance || 0)) })),
        ...sups.map((s) => ({ type: "Supplier (Payable)", name: s.name, phone: s.phone || "—", balance: roundMoney(Number(s.balance || 0)) })),
      ];
      break;
    }

    // RECEIVABLES
    case "invoice_wise_receivables":
    case "customer_and_invoice_wise":
    case "receivable_ageing_detail":
    case "customer_wise_pending_invoice":
    case "overdue_customer_report": {
      const onlyOverdue = meta.key === "overdue_customer_report";
      const rows = db
        .prepare(
          `SELECT invoice_date, due_date, invoice_no, customer_name, total_amount, paid_amount,
                  COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as due
           FROM sales_invoices
           WHERE business_id = ? AND status != 'cancelled'
             AND COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) > 0
             ${onlyOverdue ? "AND due_date IS NOT NULL AND due_date != '' AND due_date < ?" : ""}
           ORDER BY invoice_date ASC`
        )
        .all(...(onlyOverdue ? [businessId, todayIso] : [businessId])) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "dueDate", label: "Due Date" },
        { key: "invoiceNo", label: "Invoice #" },
        { key: "customer", label: "Customer" },
        { key: "total", label: "Invoice Total", align: "right", isCurrency: true },
        { key: "pending", label: "Pending", align: "right", isCurrency: true },
        { key: "ageDays", label: "Age (Days)", align: "right" },
      ];
      allRows = rows.map((r) => ({
        date: String(r.invoice_date),
        dueDate: String(r.due_date || "—"),
        invoiceNo: String(r.invoice_no),
        customer: String(r.customer_name),
        total: roundMoney(Number(r.total_amount || 0)),
        pending: roundMoney(Number(r.due || 0)),
        ageDays: daysBetween(String(r.invoice_date), todayIso),
      }));
      const sumDue = roundMoney(allRows.reduce((s, r) => s + Number(r.pending), 0));
      summaryCards = [
        { label: "Pending Invoices", value: String(allRows.length) },
        { label: "Total Receivable", value: `₹${sumDue.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "customer_wise_receivables":
    case "customer_outstanding":
    case "customer_advance_report": {
      const isAdvance = meta.key === "customer_advance_report";
      const rows = db
        .prepare(
          `SELECT name, phone, gstin, balance
           FROM customers
           WHERE business_id = ? AND ${isAdvance ? "balance < 0" : "balance > 0"}
           ORDER BY ABS(balance) DESC`
        )
        .all(businessId) as Array<Record<string, unknown>>;
      columns = [
        { key: "name", label: "Customer Name" },
        { key: "phone", label: "Phone" },
        { key: "gstin", label: "GSTIN" },
        { key: "balance", label: isAdvance ? "Advance Balance" : "Outstanding", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        name: String(r.name),
        phone: String(r.phone || "—"),
        gstin: String(r.gstin || "—"),
        balance: roundMoney(Math.abs(Number(r.balance || 0))),
      }));
      const total = roundMoney(allRows.reduce((s, r) => s + Number(r.balance), 0));
      summaryCards = [
        { label: "Customers", value: String(allRows.length) },
        { label: isAdvance ? "Total Advances" : "Total Outstanding", value: `₹${total.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "payment_received": {
      const rows = db
        .prepare(
          `SELECT cp.payment_date, c.name as customer_name, cp.payment_method, cp.reference_no, cp.amount
           FROM customer_payments cp
           JOIN customers c ON c.id = cp.customer_id
           WHERE cp.business_id = ? AND cp.payment_date BETWEEN ? AND ?
           ORDER BY cp.payment_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "customer", label: "Customer" },
        { key: "method", label: "Method" },
        { key: "ref", label: "Reference" },
        { key: "amount", label: "Amount", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        date: String(r.payment_date),
        customer: String(r.customer_name),
        method: String(r.payment_method),
        ref: String(r.reference_no || "—"),
        amount: roundMoney(Number(r.amount || 0)),
      }));
      break;
    }

    // PAYABLES
    case "bill_wise_payables":
    case "payable_ageing_detail":
    case "supplier_wise_pending_bills":
    case "overdue_supplier_report": {
      const onlyOverdue = meta.key === "overdue_supplier_report";
      const rows = db
        .prepare(
          `SELECT bill_date, due_date, bill_no, supplier_name, total_amount,
                  COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as due
           FROM purchase_invoices
           WHERE business_id = ? AND status != 'cancelled'
             AND COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) > 0
             ${onlyOverdue ? "AND due_date IS NOT NULL AND due_date != '' AND due_date < ?" : ""}
           ORDER BY bill_date ASC`
        )
        .all(...(onlyOverdue ? [businessId, todayIso] : [businessId])) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Bill Date" },
        { key: "dueDate", label: "Due Date" },
        { key: "billNo", label: "Bill #" },
        { key: "supplier", label: "Supplier" },
        { key: "total", label: "Bill Total", align: "right", isCurrency: true },
        { key: "pending", label: "Pending", align: "right", isCurrency: true },
        { key: "ageDays", label: "Age (Days)", align: "right" },
      ];
      allRows = rows.map((r) => ({
        date: String(r.bill_date),
        dueDate: String(r.due_date || "—"),
        billNo: String(r.bill_no),
        supplier: String(r.supplier_name),
        total: roundMoney(Number(r.total_amount || 0)),
        pending: roundMoney(Number(r.due || 0)),
        ageDays: daysBetween(String(r.bill_date), todayIso),
      }));
      const sumDue = roundMoney(allRows.reduce((s, r) => s + Number(r.pending), 0));
      summaryCards = [
        { label: "Pending Bills", value: String(allRows.length) },
        { label: "Total Payable", value: `₹${sumDue.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "supplier_wise_payables":
    case "supplier_outstanding":
    case "supplier_advance_report": {
      const isAdvance = meta.key === "supplier_advance_report";
      const rows = db
        .prepare(
          `SELECT name, phone, gstin, balance
           FROM suppliers
           WHERE business_id = ? AND ${isAdvance ? "balance < 0" : "balance > 0"}
           ORDER BY ABS(balance) DESC`
        )
        .all(businessId) as Array<Record<string, unknown>>;
      columns = [
        { key: "name", label: "Supplier Name" },
        { key: "phone", label: "Phone" },
        { key: "gstin", label: "GSTIN" },
        { key: "balance", label: isAdvance ? "Advance Balance" : "Payable", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        name: String(r.name),
        phone: String(r.phone || "—"),
        gstin: String(r.gstin || "—"),
        balance: roundMoney(Math.abs(Number(r.balance || 0))),
      }));
      const total = roundMoney(allRows.reduce((s, r) => s + Number(r.balance), 0));
      summaryCards = [
        { label: "Suppliers", value: String(allRows.length) },
        { label: isAdvance ? "Total Advances" : "Total Payable", value: `₹${total.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "payment_made": {
      const rows = db
        .prepare(
          `SELECT sp.payment_date, s.name as supplier_name, sp.payment_method, sp.reference_no, sp.amount
           FROM supplier_payments sp
           JOIN suppliers s ON s.id = sp.supplier_id
           WHERE sp.business_id = ? AND sp.payment_date BETWEEN ? AND ?
           ORDER BY sp.payment_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "supplier", label: "Supplier" },
        { key: "method", label: "Method" },
        { key: "ref", label: "Reference" },
        { key: "amount", label: "Amount", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        date: String(r.payment_date),
        supplier: String(r.supplier_name),
        method: String(r.payment_method),
        ref: String(r.reference_no || "—"),
        amount: roundMoney(Number(r.amount || 0)),
      }));
      break;
    }

    // ITEMS
    case "stock_summary":
    case "stock_valuation_lib":
    case "low_stock_report":
    case "out_of_stock_report":
    case "stock_ageing":
    case "stock_ledger": {
      const filterSql =
        meta.key === "low_stock_report"
          ? "AND stock_qty > 0 AND stock_qty <= low_stock_threshold"
          : meta.key === "out_of_stock_report"
          ? "AND stock_qty <= 0"
          : "";
      const rows = db
        .prepare(
          `SELECT name, sku, category, unit, stock_qty, cost_price, sale_price, low_stock_threshold, updated_at
           FROM products
           WHERE business_id = ? AND is_active = 1 ${filterSql}
           ORDER BY (stock_qty * COALESCE(cost_price, 0)) DESC`
        )
        .all(businessId) as Array<Record<string, unknown>>;
      columns = [
        { key: "name", label: "Product" },
        { key: "sku", label: "SKU" },
        { key: "category", label: "Category" },
        { key: "qty", label: "Stock Qty", align: "right" },
        { key: "cost", label: "Cost Price", align: "right", isCurrency: true },
        { key: "sale", label: "Sale Price", align: "right", isCurrency: true },
        { key: "val", label: "Stock Value", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => {
        const q = Number(r.stock_qty || 0);
        const c = roundMoney(Number(r.cost_price || 0));
        return {
          name: String(r.name),
          sku: String(r.sku || "—"),
          category: String(r.category || "General"),
          qty: `${q} ${String(r.unit || "pcs")}`,
          cost: c,
          sale: roundMoney(Number(r.sale_price || 0)),
          val: roundMoney(q * c),
        };
      });
      const totalVal = roundMoney(allRows.reduce((s, r) => s + Number(r.val), 0));
      summaryCards = [
        { label: "Items", value: String(allRows.length) },
        { label: "Total Valuation", value: `₹${totalVal.toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "item_movement": {
      const rows = db
        .prepare(
          `SELECT substr(sm.created_at, 1, 10) as dt, p.name as product_name, sm.movement_type, sm.quantity, sm.previous_qty, sm.resulting_qty, sm.reference_no
           FROM stock_movements sm
           JOIN products p ON p.id = sm.product_id
           WHERE sm.business_id = ? AND substr(sm.created_at, 1, 10) BETWEEN ? AND ?
           ORDER BY sm.created_at DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "product", label: "Product" },
        { key: "type", label: "Movement" },
        { key: "qty", label: "Qty", align: "right" },
        { key: "before", label: "Before", align: "right" },
        { key: "after", label: "After", align: "right" },
        { key: "ref", label: "Ref #" },
      ];
      allRows = rows.map((r) => ({
        date: String(r.dt),
        product: String(r.product_name),
        type: String(r.movement_type).replace(/_/g, " "),
        qty: Number(r.quantity || 0),
        before: Number(r.previous_qty || 0),
        after: Number(r.resulting_qty || 0),
        ref: String(r.reference_no || "—"),
      }));
      break;
    }

    case "fast_moving_items":
    case "slow_moving_items":
    case "non_moving_items":
    case "item_profitability": {
      const rows = db
        .prepare(
          `SELECT p.name, p.sku, p.stock_qty, p.cost_price,
                  COALESCE(SUM(CASE WHEN inv.status != 'cancelled' AND inv.invoice_date BETWEEN ? AND ? THEN si.quantity ELSE 0 END), 0) as qty_sold,
                  COALESCE(SUM(CASE WHEN inv.status != 'cancelled' AND inv.invoice_date BETWEEN ? AND ? THEN si.line_total - si.tax_amount ELSE 0 END), 0) as rev
           FROM products p
           LEFT JOIN sales_items si ON si.product_id = p.id
           LEFT JOIN sales_invoices inv ON inv.id = si.invoice_id
           WHERE p.business_id = ? AND p.is_active = 1
           GROUP BY p.id`
        )
        .all(bounds.start, bounds.end, bounds.start, bounds.end, businessId) as Array<Record<string, unknown>>;
      let filtered = rows.map((r) => {
        const qtySold = Number(r.qty_sold || 0);
        const rev = roundMoney(Number(r.rev || 0));
        const cogs = roundMoney(qtySold * Number(r.cost_price || 0));
        return {
          name: String(r.name),
          sku: String(r.sku || "—"),
          stock: Number(r.stock_qty || 0),
          qtySold,
          revenue: rev,
          cogs,
          profit: roundMoney(rev - cogs),
        };
      });
      if (meta.key === "non_moving_items") {
        filtered = filtered.filter((r) => r.qtySold === 0);
      } else if (meta.key === "slow_moving_items") {
        filtered = filtered.filter((r) => r.qtySold > 0).sort((a, b) => a.qtySold - b.qtySold);
      } else {
        filtered.sort((a, b) => b.qtySold - a.qtySold);
      }
      columns = [
        { key: "name", label: "Product" },
        { key: "sku", label: "SKU" },
        { key: "stock", label: "In Stock", align: "right" },
        { key: "qtySold", label: "Qty Sold", align: "right" },
        { key: "revenue", label: "Ex-Tax Rev", align: "right", isCurrency: true },
        { key: "cogs", label: "COGS", align: "right", isCurrency: true },
        { key: "profit", label: "Profit", align: "right", isCurrency: true },
      ];
      allRows = filtered;
      break;
    }

    case "purchase_rate_comparison": {
      const rows = db
        .prepare(
          `SELECT pi.product_name, COUNT(*) as bills, MIN(pi.unit_rate) as min_rate, MAX(pi.unit_rate) as max_rate, AVG(pi.unit_rate) as avg_rate
           FROM purchase_items pi
           JOIN purchase_invoices inv ON inv.id = pi.purchase_id
           WHERE inv.business_id = ? AND inv.status != 'cancelled'
           GROUP BY pi.product_name`
        )
        .all(businessId) as Array<Record<string, unknown>>;
      columns = [
        { key: "product", label: "Product" },
        { key: "bills", label: "Purchases", align: "right" },
        { key: "minRate", label: "Min Rate", align: "right", isCurrency: true },
        { key: "maxRate", label: "Max Rate", align: "right", isCurrency: true },
        { key: "avgRate", label: "Avg Rate", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        product: String(r.product_name),
        bills: Number(r.bills || 0),
        minRate: roundMoney(Number(r.min_rate || 0)),
        maxRate: roundMoney(Number(r.max_rate || 0)),
        avgRate: roundMoney(Number(r.avg_rate || 0)),
      }));
      break;
    }

    case "sales_rate_comparison": {
      const rows = db
        .prepare(
          `SELECT si.product_name, COUNT(*) as invoices, MIN(si.unit_price) as min_rate, MAX(si.unit_price) as max_rate, AVG(si.unit_price) as avg_rate
           FROM sales_items si
           JOIN sales_invoices inv ON inv.id = si.invoice_id
           WHERE inv.business_id = ? AND inv.status != 'cancelled'
           GROUP BY si.product_name`
        )
        .all(businessId) as Array<Record<string, unknown>>;
      columns = [
        { key: "product", label: "Product" },
        { key: "invoices", label: "Invoices", align: "right" },
        { key: "minRate", label: "Min Rate", align: "right", isCurrency: true },
        { key: "maxRate", label: "Max Rate", align: "right", isCurrency: true },
        { key: "avgRate", label: "Avg Rate", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        product: String(r.product_name),
        invoices: Number(r.invoices || 0),
        minRate: roundMoney(Number(r.min_rate || 0)),
        maxRate: roundMoney(Number(r.max_rate || 0)),
        avgRate: roundMoney(Number(r.avg_rate || 0)),
      }));
      break;
    }

    // STATUTORY
    case "gst_sales_register":
    case "gstr1_support":
    case "output_tax_summary": {
      const rows = db
        .prepare(
          `SELECT invoice_date, invoice_no, customer_name, COALESCE(customer_gstin, 'Unregistered') as gstin,
                  subtotal, cgst_amount, sgst_amount, igst_amount, tax_amount, total_amount
           FROM sales_invoices
           WHERE business_id = ? AND status != 'cancelled' AND invoice_date BETWEEN ? AND ?
           ORDER BY invoice_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "invoiceNo", label: "Invoice #" },
        { key: "customer", label: "Party" },
        { key: "gstin", label: "GSTIN" },
        { key: "taxable", label: "Taxable", align: "right", isCurrency: true },
        { key: "cgst", label: "CGST", align: "right", isCurrency: true },
        { key: "sgst", label: "SGST", align: "right", isCurrency: true },
        { key: "igst", label: "IGST", align: "right", isCurrency: true },
        { key: "total", label: "Total", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        date: String(r.invoice_date),
        invoiceNo: String(r.invoice_no),
        customer: String(r.customer_name),
        gstin: String(r.gstin),
        taxable: roundMoney(Number(r.subtotal || 0)),
        cgst: roundMoney(Number(r.cgst_amount || 0)),
        sgst: roundMoney(Number(r.sgst_amount || 0)),
        igst: roundMoney(Number(r.igst_amount || 0)),
        total: roundMoney(Number(r.total_amount || 0)),
      }));
      break;
    }

    case "gst_purchase_register":
    case "itc_summary": {
      const rows = db
        .prepare(
          `SELECT bill_date, bill_no, supplier_name, subtotal, cgst_amount, sgst_amount, igst_amount, tax_amount, total_amount
           FROM purchase_invoices
           WHERE business_id = ? AND status != 'cancelled' AND bill_date BETWEEN ? AND ?
           ORDER BY bill_date DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "date", label: "Date" },
        { key: "billNo", label: "Bill #" },
        { key: "supplier", label: "Supplier" },
        { key: "taxable", label: "Taxable", align: "right", isCurrency: true },
        { key: "cgst", label: "CGST", align: "right", isCurrency: true },
        { key: "sgst", label: "SGST", align: "right", isCurrency: true },
        { key: "igst", label: "IGST", align: "right", isCurrency: true },
        { key: "total", label: "Total", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        date: String(r.bill_date),
        billNo: String(r.bill_no),
        supplier: String(r.supplier_name),
        taxable: roundMoney(Number(r.subtotal || 0)),
        cgst: roundMoney(Number(r.cgst_amount || 0)),
        sgst: roundMoney(Number(r.sgst_amount || 0)),
        igst: roundMoney(Number(r.igst_amount || 0)),
        total: roundMoney(Number(r.total_amount || 0)),
      }));
      break;
    }

    case "gstr3b_support":
    case "tax_liability_report": {
      const outRow = db
        .prepare(
          `SELECT COALESCE(SUM(cgst_amount), 0) as cgst, COALESCE(SUM(sgst_amount), 0) as sgst, COALESCE(SUM(igst_amount), 0) as igst, COALESCE(SUM(tax_amount), 0) as total
           FROM sales_invoices WHERE business_id = ? AND status != 'cancelled' AND invoice_date BETWEEN ? AND ?`
        )
        .get(businessId, bounds.start, bounds.end) as Record<string, number>;
      const inRow = db
        .prepare(
          `SELECT COALESCE(SUM(cgst_amount), 0) as cgst, COALESCE(SUM(sgst_amount), 0) as sgst, COALESCE(SUM(igst_amount), 0) as igst, COALESCE(SUM(tax_amount), 0) as total
           FROM purchase_invoices WHERE business_id = ? AND status != 'cancelled' AND bill_date BETWEEN ? AND ?`
        )
        .get(businessId, bounds.start, bounds.end) as Record<string, number>;
      columns = [
        { key: "head", label: "Tax Component" },
        { key: "output", label: "Output Tax (Sales)", align: "right", isCurrency: true },
        { key: "input", label: "Input Tax Credit (Purchase)", align: "right", isCurrency: true },
        { key: "net", label: "Net Liability", align: "right", isCurrency: true },
      ];
      allRows = [
        { head: "CGST", output: roundMoney(outRow.cgst), input: roundMoney(inRow.cgst), net: roundMoney(outRow.cgst - inRow.cgst) },
        { head: "SGST", output: roundMoney(outRow.sgst), input: roundMoney(inRow.sgst), net: roundMoney(outRow.sgst - inRow.sgst) },
        { head: "IGST", output: roundMoney(outRow.igst), input: roundMoney(inRow.igst), net: roundMoney(outRow.igst - inRow.igst) },
        { head: "TOTAL GST", output: roundMoney(outRow.total), input: roundMoney(inRow.total), net: roundMoney(outRow.total - inRow.total) },
      ];
      summaryCards = [
        { label: "Output GST", value: `₹${roundMoney(outRow.total).toLocaleString("en-IN")}` },
        { label: "Input ITC", value: `₹${roundMoney(inRow.total).toLocaleString("en-IN")}` },
        { label: "Net Payable", value: `₹${roundMoney(outRow.total - inRow.total).toLocaleString("en-IN")}` },
      ];
      break;
    }

    case "hsn_summary": {
      const rows = db
        .prepare(
          `SELECT COALESCE(NULLIF(si.hsn_code, ''), 'UNASSIGNED') as hsn,
                  SUM(si.quantity) as qty,
                  SUM(si.line_total - si.tax_amount) as taxable,
                  SUM(si.tax_amount) as tax,
                  SUM(si.line_total) as total
           FROM sales_items si
           JOIN sales_invoices inv ON inv.id = si.invoice_id
           WHERE inv.business_id = ? AND inv.status != 'cancelled' AND inv.invoice_date BETWEEN ? AND ?
           GROUP BY hsn
           ORDER BY total DESC`
        )
        .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;
      columns = [
        { key: "hsn", label: "HSN / SAC" },
        { key: "qty", label: "Total Qty", align: "right" },
        { key: "taxable", label: "Taxable Value", align: "right", isCurrency: true },
        { key: "tax", label: "Total GST", align: "right", isCurrency: true },
        { key: "total", label: "Total Value", align: "right", isCurrency: true },
      ];
      allRows = rows.map((r) => ({
        hsn: String(r.hsn),
        qty: Number(r.qty || 0),
        taxable: roundMoney(Number(r.taxable || 0)),
        tax: roundMoney(Number(r.tax || 0)),
        total: roundMoney(Number(r.total || 0)),
      }));
      break;
    }
  }

  const paged = paginateRows(allRows, page, pageSize);
  return {
    key: meta.key,
    title: meta.title,
    category: meta.category,
    bounds: { start: bounds.start, end: bounds.end, label: bounds.label },
    generatedAt,
    disclaimer,
    summaryCards,
    columns,
    rows: paged.sliced,
    totalsRow,
    totalCount: paged.totalCount,
    page: paged.page,
    pageSize: paged.pageSize,
  };
}

// ==================================================
// UNIVERSAL CUSTOM REPORT BUILDER
// ==================================================

export type CustomReportModule =
  | "sales"
  | "purchase"
  | "customers"
  | "suppliers"
  | "inventory"
  | "finance"
  | "payments"
  | "expenses"
  | "gst"
  | "quotations"
  | "transactions";

export interface CustomReportConfig {
  id?: string;
  name?: string;
  module: CustomReportModule;
  reportType?: string;
  columns: string[];
  filters: {
    startDate?: string;
    endDate?: string;
    status?: string;
    paymentMethod?: string;
    category?: string;
    minAmount?: number;
    maxAmount?: number;
    search?: string;
  };
  groupBy?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
}

export function executeCustomReport(
  businessId: string,
  config: CustomReportConfig,
  page = 1,
  pageSize = 25
): UniversalReportResponse {
  const db = getDb();
  const start = config.filters?.startDate || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  const end = config.filters?.endDate || new Date().toISOString().slice(0, 10);

  let rawRows: Array<Record<string, string | number>> = [];

  switch (config.module) {
    case "sales": {
      const rows = db
        .prepare(
          `SELECT invoice_date as date, invoice_no as number, customer_name as party, subtotal, discount_amount as discount,
                  tax_amount as tax, total_amount as total, paid_amount as paid,
                  COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as pending,
                  COALESCE(payment_status, status) as mode, COALESCE(payment_status, status) as status
           FROM sales_invoices
           WHERE business_id = ? AND status != 'cancelled' AND invoice_date BETWEEN ? AND ?`
        )
        .all(businessId, start, end) as Array<Record<string, string | number>>;
      rawRows = rows;
      break;
    }
    case "purchase": {
      const rows = db
        .prepare(
          `SELECT bill_date as date, bill_no as number, supplier_name as party, subtotal, discount_amount as discount,
                  tax_amount as tax, total_amount as total, paid_amount as paid,
                  COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as pending,
                  COALESCE(payment_status, status) as mode, COALESCE(payment_status, status) as status
           FROM purchase_invoices
           WHERE business_id = ? AND status != 'cancelled' AND bill_date BETWEEN ? AND ?`
        )
        .all(businessId, start, end) as Array<Record<string, string | number>>;
      rawRows = rows;
      break;
    }
    case "customers": {
      rawRows = db
        .prepare(
          `SELECT name as party, COALESCE(phone, '') as phone, COALESCE(gstin, '') as gstin, balance as pending, created_at as date
           FROM customers WHERE business_id = ?`
        )
        .all(businessId) as Array<Record<string, string | number>>;
      break;
    }
    case "suppliers": {
      rawRows = db
        .prepare(
          `SELECT name as party, COALESCE(phone, '') as phone, COALESCE(gstin, '') as gstin, balance as pending, created_at as date
           FROM suppliers WHERE business_id = ?`
        )
        .all(businessId) as Array<Record<string, string | number>>;
      break;
    }
    case "inventory": {
      rawRows = db
        .prepare(
          `SELECT name as item, sku, category, unit, stock_qty as quantity, cost_price as rate,
                  sale_price as total, (stock_qty * COALESCE(cost_price, 0)) as valuation
           FROM products WHERE business_id = ? AND is_active = 1`
        )
        .all(businessId) as Array<Record<string, string | number>>;
      break;
    }
    case "quotations": {
      rawRows = db
        .prepare(
          `SELECT quotation_date as date, quotation_no as number, customer_name as party, subtotal, discount_amount as discount,
                  tax_amount as tax, total_amount as total, status
           FROM sales_quotations WHERE business_id = ? AND quotation_date BETWEEN ? AND ?`
        )
        .all(businessId, start, end) as Array<Record<string, string | number>>;
      break;
    }
    case "expenses": {
      rawRows = db
        .prepare(
          `SELECT expense_date as date, category, title as party, payment_method as mode, amount as total
           FROM expenses WHERE business_id = ? AND expense_date BETWEEN ? AND ?`
        )
        .all(businessId, start, end) as Array<Record<string, string | number>>;
      break;
    }
    default: {
      const dbk = getDayBook(businessId, { startDate: start, endDate: end, page: 1, pageSize: 200 });
      rawRows = dbk.vouchers.map((v) => ({
        date: v.voucherDate,
        number: v.voucherNo,
        party: v.narration,
        status: v.status,
        total: v.totalDebit,
      }));
      break;
    }
  }

  // Apply dynamic filters
  let filtered = rawRows;
  if (config.filters?.status && config.filters.status !== "all") {
    const st = config.filters.status.toLowerCase();
    filtered = filtered.filter((r) => String(r.status || "").toLowerCase() === st);
  }
  if (config.filters?.search?.trim()) {
    const q = config.filters.search.trim().toLowerCase();
    filtered = filtered.filter((r) =>
      Object.values(r).some((v) => String(v ?? "").toLowerCase().includes(q))
    );
  }
  if (typeof config.filters?.minAmount === "number" && Number.isFinite(config.filters.minAmount)) {
    filtered = filtered.filter((r) => Number(r.total ?? r.pending ?? 0) >= config.filters.minAmount!);
  }
  if (typeof config.filters?.maxAmount === "number" && Number.isFinite(config.filters.maxAmount)) {
    filtered = filtered.filter((r) => Number(r.total ?? r.pending ?? 0) <= config.filters.maxAmount!);
  }

  // Sort
  if (config.sortBy) {
    const dir = config.sortDir === "asc" ? 1 : -1;
    const key = config.sortBy;
    filtered = [...filtered].sort((a, b) => {
      const va = a[key] ?? "";
      const vb = b[key] ?? "";
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
  }

  const allKeys =
    config.columns && config.columns.length > 0
      ? config.columns
      : Object.keys(filtered[0] || { date: "", number: "", party: "", total: 0 });

  const columns = allKeys.map((k) => ({
    key: k,
    label: k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    align: (["subtotal", "discount", "tax", "total", "paid", "pending", "quantity", "rate", "valuation"].includes(k)
      ? "right"
      : "left") as "left" | "right",
    isCurrency: ["subtotal", "discount", "tax", "total", "paid", "pending", "rate", "valuation"].includes(k),
  }));

  const grandTotal = roundMoney(filtered.reduce((s, r) => s + Number(r.total ?? r.pending ?? r.valuation ?? 0), 0));
  const paged = paginateRows(filtered, page, pageSize);

  return {
    key: config.id || `custom_${config.module}`,
    title: config.name || `Custom ${config.module.toUpperCase()} Report`,
    category: "general",
    bounds: { start, end, label: `${start} to ${end}` },
    generatedAt: new Date().toISOString(),
    summaryCards: [
      { label: "Records", value: String(filtered.length) },
      { label: "Total Value", value: `₹${grandTotal.toLocaleString("en-IN")}`, numericValue: grandTotal },
    ],
    columns,
    rows: paged.sliced,
    totalCount: paged.totalCount,
    page: paged.page,
    pageSize: paged.pageSize,
  };
}

export function listSavedCustomReports(businessId: string) {
  return getDb()
    .prepare(
      `SELECT id, name, module, report_type, columns_json, filters_json, group_by, sort_by, sort_dir, schedule_cron, created_by_name, created_at, updated_at
       FROM saved_custom_reports WHERE business_id = ? ORDER BY updated_at DESC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
}

export function saveCustomReport(
  businessId: string,
  userId: string,
  userName: string,
  config: CustomReportConfig
) {
  const db = getDb();
  const id = `rep_${crypto.randomUUID()}`;
  const name = config.name?.trim() || `Custom ${config.module} Report`;
  db.prepare(
    `INSERT INTO saved_custom_reports (
       id, business_id, name, module, report_type, columns_json, filters_json, group_by, sort_by, sort_dir, created_by, created_by_name
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    businessId,
    name,
    config.module,
    config.reportType || "summary",
    JSON.stringify(config.columns || []),
    JSON.stringify(config.filters || {}),
    config.groupBy || null,
    config.sortBy || null,
    config.sortDir || "desc",
    userId,
    userName
  );
  return db.prepare("SELECT * FROM saved_custom_reports WHERE id = ? AND business_id = ?").get(id, businessId);
}

export function updateSavedCustomReport(
  businessId: string,
  reportId: string,
  patch: Partial<CustomReportConfig>
) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM saved_custom_reports WHERE id = ? AND business_id = ?")
    .get(reportId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Saved report not found.");
  db.prepare(
    `UPDATE saved_custom_reports
     SET name = ?, module = ?, report_type = ?, columns_json = ?, filters_json = ?, group_by = ?, sort_by = ?, sort_dir = ?, updated_at = datetime('now')
     WHERE id = ? AND business_id = ?`
  ).run(
    patch.name?.trim() || String(existing.name),
    patch.module || String(existing.module),
    patch.reportType || String(existing.report_type),
    patch.columns ? JSON.stringify(patch.columns) : String(existing.columns_json),
    patch.filters ? JSON.stringify(patch.filters) : String(existing.filters_json),
    patch.groupBy !== undefined ? patch.groupBy : (existing.group_by as string | null),
    patch.sortBy !== undefined ? patch.sortBy : (existing.sort_by as string | null),
    patch.sortDir || String(existing.sort_dir),
    reportId,
    businessId
  );
  return db.prepare("SELECT * FROM saved_custom_reports WHERE id = ? AND business_id = ?").get(reportId, businessId);
}

export function duplicateSavedCustomReport(
  businessId: string,
  reportId: string,
  userId: string,
  userName: string
) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM saved_custom_reports WHERE id = ? AND business_id = ?")
    .get(reportId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Saved report not found.");
  const newId = `rep_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO saved_custom_reports (
       id, business_id, name, module, report_type, columns_json, filters_json, group_by, sort_by, sort_dir, created_by, created_by_name
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId,
    businessId,
    `${String(existing.name)} (Copy)`,
    String(existing.module),
    String(existing.report_type),
    String(existing.columns_json),
    String(existing.filters_json),
    existing.group_by || null,
    existing.sort_by || null,
    String(existing.sort_dir || "desc"),
    userId,
    userName
  );
  return db.prepare("SELECT * FROM saved_custom_reports WHERE id = ? AND business_id = ?").get(newId, businessId);
}

export function deleteSavedCustomReport(businessId: string, reportId: string) {
  const res = getDb()
    .prepare("DELETE FROM saved_custom_reports WHERE id = ? AND business_id = ?")
    .run(reportId, businessId);
  return res.changes > 0;
}
