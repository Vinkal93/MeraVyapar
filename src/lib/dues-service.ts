import { getDb } from "./db";
import { roundMoney } from "./sales-calc";

export type DueStage = "due" | "overdue" | "defaulter";

export interface DueInvoiceItem {
  id: string;
  invoice_no: string;
  invoice_date: string;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  daysOverdue: number;
  stage: DueStage;
}

export interface DueCustomerRow {
  key: string;
  customerId: string | null;
  customerCode: string | null;
  customerName: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  gstin: string | null;
  address: string | null;
  totalDueAmount: number;
  oldestDueDate: string;
  maxDaysOverdue: number;
  stage: DueStage;
  invoiceCount: number;
  invoices: DueInvoiceItem[];
}

export interface DuesSummary {
  totalReceivable: number;
  dueCount: number;
  dueAmount: number;
  overdueCount: number;
  overdueAmount: number;
  defaulterCount: number;
  defaulterAmount: number;
}

function diffDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${toIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor((b - a) / 86400000);
}

export function classifyDueStage(daysOverdue: number): DueStage {
  if (daysOverdue > 30) return "defaulter";
  if (daysOverdue > 0) return "overdue";
  return "due";
}

export function getDuesAndDefaulters(businessId: string): {
  summary: DuesSummary;
  items: DueCustomerRow[];
  business: {
    name: string;
    gstin: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
  } | null;
} {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  const biz = db
    .prepare("SELECT name, gstin, address, phone, email FROM businesses WHERE id = ?")
    .get(businessId) as
    | {
        name: string;
        gstin: string | null;
        address: string | null;
        phone: string | null;
        email: string | null;
      }
    | undefined;

  const pendingInvoices = db
    .prepare(
      `SELECT si.id, si.invoice_no, si.customer_id, si.customer_name, si.customer_phone,
              si.invoice_date, COALESCE(si.due_date, si.invoice_date) as effective_due_date,
              si.total_amount, si.paid_amount, si.balance_due,
              c.customer_code, c.phone as cust_phone, c.whatsapp as cust_whatsapp,
              c.email as cust_email, c.gstin as cust_gstin, c.billing_address as cust_address,
              c.balance as cust_balance
       FROM sales_invoices si
       LEFT JOIN customers c ON c.id = si.customer_id
       WHERE si.business_id = ?
         AND si.status = 'confirmed'
         AND si.balance_due > 0
       ORDER BY effective_due_date ASC, si.created_at ASC`
    )
    .all(businessId) as Array<{
    id: string;
    invoice_no: string;
    customer_id: string | null;
    customer_name: string;
    customer_phone: string | null;
    invoice_date: string;
    effective_due_date: string;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    customer_code: string | null;
    cust_phone: string | null;
    cust_whatsapp: string | null;
    cust_email: string | null;
    cust_gstin: string | null;
    cust_address: string | null;
    cust_balance: number | null;
  }>;

  const grouped = new Map<string, DueCustomerRow>();

  for (const inv of pendingInvoices) {
    const key = inv.customer_id || `name:${inv.customer_name.toLowerCase()}`;
    const daysOverdue = diffDays(inv.effective_due_date, today);
    const stage = classifyDueStage(daysOverdue);

    const invItem: DueInvoiceItem = {
      id: inv.id,
      invoice_no: inv.invoice_no,
      invoice_date: inv.invoice_date,
      due_date: inv.effective_due_date,
      total_amount: roundMoney(inv.total_amount),
      paid_amount: roundMoney(inv.paid_amount),
      balance_due: roundMoney(inv.balance_due),
      daysOverdue,
      stage,
    };

    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        key,
        customerId: inv.customer_id,
        customerCode: inv.customer_code,
        customerName: inv.customer_name || "Customer",
        phone: inv.cust_phone || inv.customer_phone,
        whatsapp: inv.cust_whatsapp || inv.cust_phone || inv.customer_phone,
        email: inv.cust_email,
        gstin: inv.cust_gstin,
        address: inv.cust_address,
        totalDueAmount: roundMoney(inv.balance_due),
        oldestDueDate: inv.effective_due_date,
        maxDaysOverdue: daysOverdue,
        stage,
        invoiceCount: 1,
        invoices: [invItem],
      });
    } else {
      existing.totalDueAmount = roundMoney(existing.totalDueAmount + inv.balance_due);
      existing.invoiceCount += 1;
      existing.invoices.push(invItem);
      if (inv.effective_due_date < existing.oldestDueDate) {
        existing.oldestDueDate = inv.effective_due_date;
      }
      if (daysOverdue > existing.maxDaysOverdue) {
        existing.maxDaysOverdue = daysOverdue;
        existing.stage = classifyDueStage(existing.maxDaysOverdue);
      }
    }
  }

  // Also include customers with positive opening balance (debt) not covered by invoices
  const custWithBalance = db
    .prepare(
      `SELECT id, customer_code, name, phone, whatsapp, email, gstin, billing_address, balance, created_at
       FROM customers
       WHERE business_id = ? AND balance > 0`
    )
    .all(businessId) as Array<{
    id: string;
    customer_code: string | null;
    name: string;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    gstin: string | null;
    billing_address: string | null;
    balance: number;
    created_at: string;
  }>;

  for (const c of custWithBalance) {
    if (!grouped.has(c.id)) {
      const createdDate = c.created_at.slice(0, 10);
      const daysOverdue = diffDays(createdDate, today);
      grouped.set(c.id, {
        key: c.id,
        customerId: c.id,
        customerCode: c.customer_code,
        customerName: c.name,
        phone: c.phone,
        whatsapp: c.whatsapp || c.phone,
        email: c.email,
        gstin: c.gstin,
        address: c.billing_address,
        totalDueAmount: roundMoney(c.balance),
        oldestDueDate: createdDate,
        maxDaysOverdue: daysOverdue,
        stage: classifyDueStage(daysOverdue),
        invoiceCount: 0,
        invoices: [],
      });
    }
  }

  const items = Array.from(grouped.values()).sort(
    (a, b) => b.maxDaysOverdue - a.maxDaysOverdue || b.totalDueAmount - a.totalDueAmount
  );

  const summary: DuesSummary = {
    totalReceivable: 0,
    dueCount: 0,
    dueAmount: 0,
    overdueCount: 0,
    overdueAmount: 0,
    defaulterCount: 0,
    defaulterAmount: 0,
  };

  for (const item of items) {
    summary.totalReceivable = roundMoney(summary.totalReceivable + item.totalDueAmount);
    if (item.stage === "defaulter") {
      summary.defaulterCount += 1;
      summary.defaulterAmount = roundMoney(summary.defaulterAmount + item.totalDueAmount);
    } else if (item.stage === "overdue") {
      summary.overdueCount += 1;
      summary.overdueAmount = roundMoney(summary.overdueAmount + item.totalDueAmount);
    } else {
      summary.dueCount += 1;
      summary.dueAmount = roundMoney(summary.dueAmount + item.totalDueAmount);
    }
  }

  return {
    summary,
    items,
    business: biz ? { ...biz } : null,
  };
}
