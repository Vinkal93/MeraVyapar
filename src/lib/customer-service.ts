import crypto from "node:crypto";
import { postPaymentReceiptVoucher } from "./accounting-integration";
import { recordAuditEvent } from "./audit-service";
import { getDb } from "./db";
import { roundMoney } from "./sales-calc";
import type { PaymentMethod } from "./sales-service";

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type CustomerTab = "all" | "active" | "inactive" | "outstanding" | "overdue";

export interface CustomerSummary {
  totalCustomers: number;
  activeCustomers: number;
  totalReceivables: number;
  overduePayments: number;
}

export function getCustomerSummary(businessId: string): CustomerSummary {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  const custRow = db
    .prepare(
      `SELECT
         COUNT(*) as total_cnt,
         SUM(CASE WHEN COALESCE(status, 'active') = 'active' THEN 1 ELSE 0 END) as active_cnt,
         COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as receivables
       FROM customers
       WHERE business_id = ?`
    )
    .get(businessId) as {
    total_cnt: number;
    active_cnt: number | null;
    receivables: number;
  };

  const overdueRow = db
    .prepare(
      `SELECT COALESCE(SUM(balance_due), 0) as overdue
       FROM sales_invoices
       WHERE business_id = ?
         AND status = 'confirmed'
         AND balance_due > 0
         AND due_date IS NOT NULL
         AND due_date < ?`
    )
    .get(businessId, today) as { overdue: number };

  return {
    totalCustomers: custRow.total_cnt ?? 0,
    activeCustomers: custRow.active_cnt ?? 0,
    totalReceivables: roundMoney(custRow.receivables ?? 0),
    overduePayments: roundMoney(overdueRow.overdue ?? 0),
  };
}

export interface CustomerListRow {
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
  total_sales: number;
  total_received: number;
  last_tx_date: string | null;
  overdue_amount: number;
}

export function getCustomers(
  businessId: string,
  filters: {
    tab?: CustomerTab;
    q?: string;
    customerType?: string;
    category?: string;
    state?: string;
    sortBy?: "name" | "balance" | "total_sales" | "created_at";
    sortDir?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  } = {}
) {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const where: string[] = ["c.business_id = ?"];
  const params: Array<string | number> = [businessId];

  if (filters.q && filters.q.trim()) {
    const like = `%${filters.q.trim()}%`;
    where.push(
      `(c.name LIKE ? OR COALESCE(c.phone, '') LIKE ? OR COALESCE(c.customer_code, '') LIKE ? OR COALESCE(c.gstin, '') LIKE ? OR COALESCE(c.email, '') LIKE ? OR COALESCE(c.business_name, '') LIKE ?)`
    );
    params.push(like, like, like, like, like, like);
  }

  if (filters.customerType && filters.customerType !== "all") {
    where.push("COALESCE(c.customer_type, 'retail') = ?");
    params.push(filters.customerType);
  }
  if (filters.category && filters.category !== "all") {
    where.push("COALESCE(c.category, 'General') = ?");
    params.push(filters.category);
  }
  if (filters.state && filters.state !== "all") {
    where.push("c.state = ?");
    params.push(filters.state);
  }

  const tab = filters.tab ?? "all";
  if (tab === "active") {
    where.push("COALESCE(c.status, 'active') = 'active'");
  } else if (tab === "inactive") {
    where.push("COALESCE(c.status, 'active') = 'inactive'");
  } else if (tab === "outstanding") {
    where.push("c.balance > 0");
  } else if (tab === "overdue") {
    where.push(
      `EXISTS (
         SELECT 1 FROM sales_invoices si
         WHERE si.customer_id = c.id AND si.business_id = c.business_id
           AND si.status = 'confirmed' AND si.balance_due > 0
           AND si.due_date IS NOT NULL AND si.due_date < ?
       )`
    );
    params.push(today);
  }

  const whereSql = where.join(" AND ");
  const countRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM customers c WHERE ${whereSql}`)
    .get(...params) as { cnt: number };

  const sortColMap: Record<string, string> = {
    name: "c.name",
    balance: "c.balance",
    total_sales: "total_sales",
    created_at: "c.created_at",
  };
  const sortCol = sortColMap[filters.sortBy ?? "created_at"] ?? "c.created_at";
  const sortDir = filters.sortDir === "asc" ? "ASC" : "DESC";

  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 10));
  const total = countRow.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, filters.page ?? 1));
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT c.id, c.customer_code, c.name, c.phone, c.email,
              COALESCE(c.customer_type, 'retail') as customer_type,
              c.business_name, c.gstin, COALESCE(c.category, 'General') as category,
              c.state, c.balance, COALESCE(c.credit_limit, 0) as credit_limit,
              COALESCE(c.status, 'active') as status,
              COALESCE((SELECT SUM(si.total_amount - si.return_amount)
                        FROM sales_invoices si
                        WHERE si.customer_id = c.id AND si.business_id = c.business_id AND si.status = 'confirmed'), 0) as total_sales,
              COALESCE((SELECT SUM(si.paid_amount)
                        FROM sales_invoices si
                        WHERE si.customer_id = c.id AND si.business_id = c.business_id AND si.status = 'confirmed'), 0) as total_received,
              (SELECT MAX(si.invoice_date)
               FROM sales_invoices si
               WHERE si.customer_id = c.id AND si.business_id = c.business_id AND si.status = 'confirmed') as last_tx_date,
              COALESCE((SELECT SUM(si.balance_due)
                        FROM sales_invoices si
                        WHERE si.customer_id = c.id AND si.business_id = c.business_id
                          AND si.status = 'confirmed' AND si.balance_due > 0
                          AND si.due_date IS NOT NULL AND si.due_date < ?), 0) as overdue_amount
       FROM customers c
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}
       LIMIT ? OFFSET ?`
    )
    .all(today, ...params, pageSize, offset) as CustomerListRow[];

  const countsRow = db
    .prepare(
      `SELECT
         COUNT(*) as all_cnt,
         SUM(CASE WHEN COALESCE(status, 'active') = 'active' THEN 1 ELSE 0 END) as active_cnt,
         SUM(CASE WHEN COALESCE(status, 'active') = 'inactive' THEN 1 ELSE 0 END) as inactive_cnt,
         SUM(CASE WHEN balance > 0 THEN 1 ELSE 0 END) as out_cnt
       FROM customers
       WHERE business_id = ?`
    )
    .get(businessId) as {
    all_cnt: number;
    active_cnt: number | null;
    inactive_cnt: number | null;
    out_cnt: number | null;
  };

  const overdueCntRow = db
    .prepare(
      `SELECT COUNT(DISTINCT customer_id) as cnt
       FROM sales_invoices
       WHERE business_id = ? AND customer_id IS NOT NULL
         AND status = 'confirmed' AND balance_due > 0
         AND due_date IS NOT NULL AND due_date < ?`
    )
    .get(businessId, today) as { cnt: number };

  const states = db
    .prepare(
      "SELECT DISTINCT state as s FROM customers WHERE business_id = ? AND state IS NOT NULL AND state != '' ORDER BY s ASC"
    )
    .all(businessId) as Array<{ s: string }>;

  return {
    items: rows.map((r) => ({ ...r })),
    total,
    page,
    pageSize,
    counts: {
      all: countsRow.all_cnt ?? 0,
      active: countsRow.active_cnt ?? 0,
      inactive: countsRow.inactive_cnt ?? 0,
      outstanding: countsRow.out_cnt ?? 0,
      overdue: overdueCntRow.cnt ?? 0,
    },
    states: states.map((s) => s.s),
  };
}

export interface CreateCustomerInput {
  name: string;
  customerType?: "individual" | "business" | "retail" | "wholesale";
  phone?: string;
  altPhone?: string;
  email?: string;
  whatsapp?: string;
  businessName?: string;
  gstType?: string;
  gstin?: string;
  pan?: string;
  category?: string;
  billingAddress?: string;
  shippingAddress?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  country?: string;
  openingBalance?: number;
  openingBalanceType?: "receivable" | "advance";
  creditLimit?: number;
  creditPeriodDays?: number;
  paymentTerms?: string;
  notes?: string;
  tags?: string;
  status?: "active" | "inactive";
}

function validateCustomerFields(input: Partial<CreateCustomerInput>) {
  if (input.email && input.email.trim() && !EMAIL_REGEX.test(input.email.trim())) {
    throw new Error("Invalid email address format.");
  }
  if (input.gstin && input.gstin.trim()) {
    const clean = input.gstin.trim().toUpperCase();
    if (!GSTIN_REGEX.test(clean)) {
      throw new Error("Invalid GSTIN format (must be 15-character GSTIN).");
    }
  }
  if (input.creditLimit !== undefined && Number(input.creditLimit) < 0) {
    throw new Error("Credit limit cannot be negative.");
  }
  if (input.openingBalance !== undefined && Number(input.openingBalance) < 0) {
    throw new Error("Opening balance amount cannot be negative.");
  }
}

export function createCustomer(
  businessId: string,
  _userId: string,
  _userName: string,
  input: CreateCustomerInput
) {
  const name = input.name?.trim();
  if (!name) throw new Error("Customer name is required.");
  validateCustomerFields(input);

  const phone = input.phone?.trim() || null;
  const gstin = input.gstin?.trim().toUpperCase() || null;
  const db = getDb();

  if (phone) {
    const dupPhone = db
      .prepare("SELECT id FROM customers WHERE business_id = ? AND phone = ? LIMIT 1")
      .get(businessId, phone);
    if (dupPhone) {
      throw new Error(`A customer with mobile number "${phone}" already exists.`);
    }
  }

  if (gstin) {
    const dupGstin = db
      .prepare("SELECT id FROM customers WHERE business_id = ? AND gstin = ? LIMIT 1")
      .get(businessId, gstin);
    if (dupGstin) {
      throw new Error(`A customer with GSTIN "${gstin}" already exists.`);
    }
  }

  const openingAmt = roundMoney(Math.max(0, Number(input.openingBalance ?? 0)));
  const openingType =
    input.openingBalanceType === "advance" ? "advance" : "receivable";
  const initialBalance =
    openingType === "advance" ? -openingAmt : openingAmt;

  const id = `cus_${crypto.randomUUID()}`;
  let customerCode = "";

  db.exec("BEGIN");
  try {
    const biz = db
      .prepare(
        "SELECT COALESCE(customer_prefix, 'CUST') as prefix, COALESCE(next_customer_seq, 103) as seq FROM businesses WHERE id = ?"
      )
      .get(businessId) as { prefix: string; seq: number };
    customerCode = `${biz.prefix}-${biz.seq}`;
    db.prepare("UPDATE businesses SET next_customer_seq = ? WHERE id = ?").run(
      biz.seq + 1,
      businessId
    );

    db.prepare(
      `INSERT INTO customers (
         id, business_id, customer_code, name, customer_type, phone, alt_phone,
         email, whatsapp, business_name, gst_type, gstin, pan, category,
         billing_address, shipping_address, city, district, state, pincode, country,
         opening_balance, opening_balance_type, balance, credit_limit,
         credit_period_days, payment_terms, notes, tags, status, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      businessId,
      customerCode,
      name,
      input.customerType ?? "retail",
      phone,
      input.altPhone?.trim() || null,
      input.email?.trim() || null,
      input.whatsapp?.trim() || null,
      input.businessName?.trim() || null,
      input.gstType ?? "unregistered",
      gstin,
      input.pan?.trim().toUpperCase() || null,
      input.category?.trim() || "General",
      input.billingAddress?.trim() || null,
      input.shippingAddress?.trim() || null,
      input.city?.trim() || null,
      input.district?.trim() || null,
      input.state?.trim() || null,
      input.pincode?.trim() || null,
      input.country?.trim() || "India",
      openingAmt,
      openingType,
      initialBalance,
      roundMoney(Math.max(0, Number(input.creditLimit ?? 0))),
      Math.max(0, Math.floor(Number(input.creditPeriodDays ?? 30))),
      input.paymentTerms?.trim() || null,
      input.notes?.trim() || null,
      input.tags?.trim() || null,
      input.status === "inactive" ? "inactive" : "active"
    );

    if (openingAmt > 0) {
      db.prepare(
        `INSERT INTO customer_ledger (
           id, business_id, customer_id, reference_no, entry_type,
           debit, credit, balance_after, notes
         ) VALUES (?, ?, ?, ?, 'opening', ?, ?, ?, ?)`
      ).run(
        `cl_${crypto.randomUUID()}`,
        businessId,
        id,
        customerCode,
        openingType === "receivable" ? openingAmt : 0,
        openingType === "advance" ? openingAmt : 0,
        initialBalance,
        `Opening Balance (${openingType})`
      );
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name)
       VALUES (?, ?, 'customer', 'New Customer', ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, `${name} (${customerCode})`);

    recordAuditEvent(db, {
      businessId,
      userId: _userId,
      userName: _userName,
      module: "customers",
      actionType: "Customer Created",
      entityType: "customer",
      entityId: id,
      transactionRef: customerCode,
      description: `Created customer ${name} (${customerCode})`,
      afterState: { name, customerCode, phone },
      idempotencyKey: `aud:cust:${id}`,
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { id, customerCode, name };
}

export function updateCustomer(
  businessId: string,
  customerId: string,
  input: Partial<CreateCustomerInput>
) {
  validateCustomerFields(input);
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM customers WHERE id = ? AND business_id = ?")
    .get(customerId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Customer not found.");

  const nextPhone =
    input.phone !== undefined
      ? input.phone.trim() || null
      : (existing.phone as string | null);
  const nextGstin =
    input.gstin !== undefined
      ? input.gstin.trim().toUpperCase() || null
      : (existing.gstin as string | null);

  if (nextPhone && nextPhone !== existing.phone) {
    const dup = db
      .prepare(
        "SELECT id FROM customers WHERE business_id = ? AND phone = ? AND id != ? LIMIT 1"
      )
      .get(businessId, nextPhone, customerId);
    if (dup) throw new Error(`Mobile number "${nextPhone}" is already in use.`);
  }

  if (nextGstin && nextGstin !== existing.gstin) {
    const dupG = db
      .prepare(
        "SELECT id FROM customers WHERE business_id = ? AND gstin = ? AND id != ? LIMIT 1"
      )
      .get(businessId, nextGstin, customerId);
    if (dupG) throw new Error(`GSTIN "${nextGstin}" is already in use.`);
  }

  db.prepare(
    `UPDATE customers SET
       name = ?, customer_type = ?, phone = ?, alt_phone = ?, email = ?, whatsapp = ?,
       business_name = ?, gst_type = ?, gstin = ?, pan = ?, category = ?,
       billing_address = ?, shipping_address = ?, city = ?, district = ?, state = ?,
       pincode = ?, country = ?, credit_limit = ?, credit_period_days = ?,
       payment_terms = ?, notes = ?, tags = ?, status = ?, updated_at = datetime('now')
     WHERE id = ? AND business_id = ?`
  ).run(
    input.name?.trim() || (existing.name as string),
    input.customerType || (existing.customer_type as string) || "retail",
    nextPhone,
    input.altPhone !== undefined ? input.altPhone.trim() || null : existing.alt_phone,
    input.email !== undefined ? input.email.trim() || null : existing.email,
    input.whatsapp !== undefined ? input.whatsapp.trim() || null : existing.whatsapp,
    input.businessName !== undefined
      ? input.businessName.trim() || null
      : existing.business_name,
    input.gstType || existing.gst_type || "unregistered",
    nextGstin,
    input.pan !== undefined
      ? input.pan.trim().toUpperCase() || null
      : existing.pan,
    input.category?.trim() || existing.category || "General",
    input.billingAddress !== undefined
      ? input.billingAddress.trim() || null
      : existing.billing_address,
    input.shippingAddress !== undefined
      ? input.shippingAddress.trim() || null
      : existing.shipping_address,
    input.city !== undefined ? input.city.trim() || null : existing.city,
    input.district !== undefined ? input.district.trim() || null : existing.district,
    input.state !== undefined ? input.state.trim() || null : existing.state,
    input.pincode !== undefined ? input.pincode.trim() || null : existing.pincode,
    input.country !== undefined ? input.country.trim() || "India" : existing.country,
    input.creditLimit !== undefined
      ? roundMoney(Math.max(0, Number(input.creditLimit)))
      : existing.credit_limit,
    input.creditPeriodDays !== undefined
      ? Math.max(0, Math.floor(Number(input.creditPeriodDays)))
      : existing.credit_period_days,
    input.paymentTerms !== undefined
      ? input.paymentTerms.trim() || null
      : existing.payment_terms,
    input.notes !== undefined ? input.notes.trim() || null : existing.notes,
    input.tags !== undefined ? input.tags.trim() || null : existing.tags,
    input.status || existing.status || "active",
    customerId,
    businessId
  );

  return { ok: true };
}

export function getCustomerDetail(businessId: string, customerId: string) {
  const db = getDb();
  const customer = db
    .prepare("SELECT * FROM customers WHERE id = ? AND business_id = ?")
    .get(customerId, businessId) as Record<string, unknown> | undefined;

  if (!customer) return null;

  const salesHistory = db
    .prepare(
      `SELECT id, invoice_no, invoice_date, due_date, total_amount,
              paid_amount, balance_due, payment_status, status
       FROM sales_invoices
       WHERE business_id = ? AND customer_id = ?
       ORDER BY invoice_date DESC, created_at DESC`
    )
    .all(businessId, customerId) as Array<{
    id: string;
    invoice_no: string;
    invoice_date: string;
    due_date: string | null;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    payment_status: string;
    status: string;
  }>;

  const invoicePayments = db
    .prepare(
      `SELECT ip.id, ip.created_at as payment_date, ip.amount, ip.payment_method,
              ip.reference_no, ip.status, si.invoice_no
       FROM invoice_payments ip
       JOIN sales_invoices si ON si.id = ip.invoice_id
       WHERE ip.business_id = ? AND si.customer_id = ?
       ORDER BY ip.created_at DESC`
    )
    .all(businessId, customerId) as Array<Record<string, unknown>>;

  const ledger = db
    .prepare(
      `SELECT id, reference_no, entry_type, debit, credit, balance_after, notes, created_at
       FROM customer_ledger
       WHERE business_id = ? AND customer_id = ?
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(businessId, customerId) as Array<Record<string, unknown>>;

  const totalSales = roundMoney(
    salesHistory
      .filter((s) => s.status === "confirmed")
      .reduce((acc, s) => acc + s.total_amount, 0)
  );
  const totalReceived = roundMoney(
    salesHistory
      .filter((s) => s.status === "confirmed")
      .reduce((acc, s) => acc + s.paid_amount, 0)
  );

  const rawBal = Number(customer.balance ?? 0);
  const outstandingAmount = rawBal > 0 ? roundMoney(rawBal) : 0;
  const advanceAmount = rawBal < 0 ? roundMoney(Math.abs(rawBal)) : 0;
  const creditLimit = Number(customer.credit_limit ?? 0);
  const availableCredit =
    creditLimit > 0 ? roundMoney(Math.max(0, creditLimit - outstandingAmount)) : null;

  return {
    customer: { ...customer },
    financialSummary: {
      totalSales,
      totalReceived,
      outstandingAmount,
      advanceAmount,
      creditLimit,
      availableCredit,
    },
    salesHistory: salesHistory.map((s) => ({ ...s })),
    payments: invoicePayments.map((p) => ({ ...p })),
    ledger: ledger.map((l) => ({ ...l })),
  };
}

export function recordCustomerPayment(
  businessId: string,
  userId: string,
  userName: string,
  input: {
    customerId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate?: string;
    depositAccount?: string;
    referenceNo?: string;
    notes?: string;
    allocations?: Array<{ invoiceId: string; amount: number }>;
    idempotencyKey?: string;
  }
) {
  const db = getDb();
  if (input.idempotencyKey) {
    const existing = db
      .prepare(
        "SELECT id, amount, unallocated_amount FROM customer_payments WHERE business_id = ? AND idempotency_key = ? LIMIT 1"
      )
      .get(businessId, input.idempotencyKey) as
      | { id: string; amount: number; unallocated_amount: number }
      | undefined;
    if (existing) {
      return {
        paymentId: existing.id,
        amount: existing.amount,
        unallocatedAmount: existing.unallocated_amount,
        idempotentHit: true,
      };
    }
  }

  const cust = db
    .prepare("SELECT id, name, balance FROM customers WHERE id = ? AND business_id = ?")
    .get(input.customerId, businessId) as
    | { id: string; name: string; balance: number }
    | undefined;
  if (!cust) throw new Error("Customer not found.");

  const totalAmount = roundMoney(Number(input.amount));
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  const paymentDate = input.paymentDate?.trim() || new Date().toISOString().slice(0, 10);
  const depositAccount =
    input.depositAccount?.trim() ||
    (input.paymentMethod === "cash" ? "Cash Drawer" : "Primary Bank");
  const paymentId = `cpay_${crypto.randomUUID()}`;

  let remainingToAllocate = totalAmount;
  const allocations = Array.isArray(input.allocations) ? input.allocations : [];

  db.exec("BEGIN");
  try {
    for (const alloc of allocations) {
      if (remainingToAllocate <= 0) break;
      const reqAmt = roundMoney(Number(alloc.amount));
      if (reqAmt <= 0) continue;

      const inv = db
        .prepare(
          "SELECT id, invoice_no, total_amount, paid_amount, balance_due, status FROM sales_invoices WHERE id = ? AND business_id = ? AND customer_id = ?"
        )
        .get(alloc.invoiceId, businessId, cust.id) as
        | {
            id: string;
            invoice_no: string;
            total_amount: number;
            paid_amount: number;
            balance_due: number;
            status: string;
          }
        | undefined;

      if (!inv || inv.status !== "confirmed" || inv.balance_due <= 0) continue;

      const applyAmt = roundMoney(
        Math.min(reqAmt, inv.balance_due, remainingToAllocate)
      );
      if (applyAmt <= 0) continue;

      const nextPaid = roundMoney(inv.paid_amount + applyAmt);
      const nextDue = roundMoney(Math.max(0, inv.total_amount - nextPaid));
      const nextStatus = nextDue === 0 ? "paid" : "partially_paid";

      db.prepare(
        "UPDATE sales_invoices SET paid_amount = ?, balance_due = ?, payment_status = ? WHERE id = ? AND business_id = ?"
      ).run(nextPaid, nextDue, nextStatus, inv.id, businessId);

      db.prepare(
        `INSERT INTO invoice_payments (
           id, business_id, invoice_id, amount, payment_method, reference_no,
           account_name, status, recorded_by, recorded_by_name
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`
      ).run(
        `pay_${crypto.randomUUID()}`,
        businessId,
        inv.id,
        applyAmt,
        input.paymentMethod,
        input.referenceNo?.trim() || null,
        depositAccount,
        userId,
        userName
      );

      remainingToAllocate = roundMoney(remainingToAllocate - applyAmt);
    }

    db.prepare(
      `INSERT INTO customer_payments (
         id, business_id, customer_id, amount, unallocated_amount,
         payment_method, deposit_account, reference_no, payment_date,
         notes, recorded_by, recorded_by_name, idempotency_key
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      paymentId,
      businessId,
      cust.id,
      totalAmount,
      remainingToAllocate,
      input.paymentMethod,
      depositAccount,
      input.referenceNo?.trim() || null,
      paymentDate,
      input.notes?.trim() || null,
      userId,
      userName,
      input.idempotencyKey ?? null
    );

    const nextCustBal = roundMoney(cust.balance - totalAmount);
    db.prepare(
      "UPDATE customers SET balance = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
    ).run(nextCustBal, cust.id, businessId);

    db.prepare(
      `INSERT INTO customer_ledger (
         id, business_id, customer_id, payment_id, reference_no,
         entry_type, debit, credit, balance_after, notes
       ) VALUES (?, ?, ?, ?, ?, 'payment', 0, ?, ?, ?)`
    ).run(
      `cl_${crypto.randomUUID()}`,
      businessId,
      cust.id,
      paymentId,
      input.referenceNo?.trim() || paymentId.slice(0, 12),
      totalAmount,
      nextCustBal,
      input.notes?.trim() || `Payment via ${input.paymentMethod}`
    );

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'customer', 'Customer Payment', ?, ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, cust.name, totalAmount);

    postPaymentReceiptVoucher(db, {
      businessId,
      kind: "receipt",
      sourceType: "customer_payment",
      sourceId: paymentId,
      referenceNo: input.referenceNo?.trim() || paymentId.slice(0, 12),
      amount: totalAmount,
      date: paymentDate,
      paymentMethod: input.paymentMethod,
      userId,
      userName,
      narration: `Customer receipt from ${cust.name}`,
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return {
    paymentId,
    amount: totalAmount,
    unallocatedAmount: remainingToAllocate,
    idempotentHit: false,
  };
}

export function getCustomerStatement(
  businessId: string,
  customerId: string,
  startDate: string,
  endDate: string
) {
  const db = getDb();
  const cust = db
    .prepare("SELECT id, name, customer_code, phone, gstin, billing_address FROM customers WHERE id = ? AND business_id = ?")
    .get(customerId, businessId) as Record<string, unknown> | undefined;
  if (!cust) return null;

  const priorRow = db
    .prepare(
      `SELECT COALESCE(SUM(debit - credit), 0) as net
       FROM customer_ledger
       WHERE business_id = ? AND customer_id = ? AND date(created_at) < date(?)`
    )
    .get(businessId, customerId, startDate) as { net: number };

  const entries = db
    .prepare(
      `SELECT id, reference_no, entry_type, debit, credit, balance_after, notes, created_at
       FROM customer_ledger
       WHERE business_id = ? AND customer_id = ?
         AND date(created_at) BETWEEN date(?) AND date(?)
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(businessId, customerId, startDate, endDate) as Array<{
    id: string;
    reference_no: string | null;
    entry_type: string;
    debit: number;
    credit: number;
    balance_after: number;
    notes: string | null;
    created_at: string;
  }>;

  const openingBalance = roundMoney(priorRow.net ?? 0);
  const closingBalance =
    entries.length > 0
      ? roundMoney(entries[entries.length - 1].balance_after)
      : openingBalance;

  return {
    customer: { ...cust },
    startDate,
    endDate,
    openingBalance,
    closingBalance,
    entries: entries.map((e) => ({ ...e })),
  };
}
