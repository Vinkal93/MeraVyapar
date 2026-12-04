import crypto from "node:crypto";
import { postPaymentReceiptVoucher } from "./accounting-integration";
import { recordAuditEvent } from "./audit-service";
import { getDb } from "./db";
import { createPurchase } from "./purchase-service";
import { calculateInvoiceTotals, roundMoney } from "./sales-calc";
import type { PaymentMethod } from "./sales-service";

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export type SupplierTab = "all" | "active" | "inactive" | "payables_due" | "overdue";

export interface SupplierSummary {
  totalSuppliers: number;
  activeSuppliers: number;
  totalPayables: number;
  overduePayables: number;
}

export function getSupplierSummary(businessId: string): SupplierSummary {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  const supRow = db
    .prepare(
      `SELECT
         COUNT(*) as total_cnt,
         SUM(CASE WHEN COALESCE(status, 'active') = 'active' THEN 1 ELSE 0 END) as active_cnt,
         COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as payables
       FROM suppliers
       WHERE business_id = ?`
    )
    .get(businessId) as {
    total_cnt: number;
    active_cnt: number | null;
    payables: number;
  };

  const overdueRow = db
    .prepare(
      `SELECT COALESCE(SUM(balance_due), 0) as overdue
       FROM purchase_invoices
       WHERE business_id = ?
         AND status = 'confirmed'
         AND balance_due > 0
         AND due_date IS NOT NULL
         AND due_date < ?`
    )
    .get(businessId, today) as { overdue: number };

  return {
    totalSuppliers: supRow.total_cnt ?? 0,
    activeSuppliers: supRow.active_cnt ?? 0,
    totalPayables: roundMoney(supRow.payables ?? 0),
    overduePayables: roundMoney(overdueRow.overdue ?? 0),
  };
}

export interface SupplierListRow {
  id: string;
  supplier_code: string | null;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  supplier_type: string;
  category: string;
  business_name: string | null;
  gstin: string | null;
  state: string | null;
  balance: number;
  credit_limit: number;
  status: string;
  total_purchases: number;
  total_paid: number;
  last_purchase_date: string | null;
}

export function getSuppliers(
  businessId: string,
  filters: {
    tab?: SupplierTab;
    q?: string;
    supplierType?: string;
    category?: string;
    state?: string;
    sortBy?: "name" | "balance" | "total_purchases" | "created_at";
    sortDir?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  } = {}
) {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const where: string[] = ["s.business_id = ?"];
  const params: Array<string | number> = [businessId];

  if (filters.q && filters.q.trim()) {
    const like = `%${filters.q.trim()}%`;
    where.push(
      `(s.name LIKE ? OR COALESCE(s.supplier_code, '') LIKE ? OR COALESCE(s.phone, '') LIKE ? OR COALESCE(s.business_name, '') LIKE ? OR COALESCE(s.gstin, '') LIKE ? OR COALESCE(s.email, '') LIKE ?)`
    );
    params.push(like, like, like, like, like, like);
  }

  if (filters.supplierType && filters.supplierType !== "all") {
    where.push("COALESCE(s.supplier_type, 'distributor') = ?");
    params.push(filters.supplierType);
  }
  if (filters.category && filters.category !== "all") {
    where.push("COALESCE(s.category, 'General') = ?");
    params.push(filters.category);
  }
  if (filters.state && filters.state !== "all") {
    where.push("s.state = ?");
    params.push(filters.state);
  }

  const tab = filters.tab ?? "all";
  if (tab === "active") {
    where.push("COALESCE(s.status, 'active') = 'active'");
  } else if (tab === "inactive") {
    where.push("COALESCE(s.status, 'active') = 'inactive'");
  } else if (tab === "payables_due") {
    where.push("s.balance > 0");
  } else if (tab === "overdue") {
    where.push(
      `EXISTS (
         SELECT 1 FROM purchase_invoices pi
         WHERE pi.supplier_id = s.id AND pi.business_id = s.business_id
           AND pi.status = 'confirmed' AND pi.balance_due > 0
           AND pi.due_date IS NOT NULL AND pi.due_date < ?
       )`
    );
    params.push(today);
  }

  const whereSql = where.join(" AND ");
  const countRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM suppliers s WHERE ${whereSql}`)
    .get(...params) as { cnt: number };

  const sortColMap: Record<string, string> = {
    name: "s.name",
    balance: "s.balance",
    total_purchases: "total_purchases",
    created_at: "s.created_at",
  };
  const sortCol = sortColMap[filters.sortBy ?? "created_at"] ?? "s.created_at";
  const sortDir = filters.sortDir === "asc" ? "ASC" : "DESC";

  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 10));
  const total = countRow.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, filters.page ?? 1));
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT s.id, s.supplier_code, s.name, s.contact_person, s.phone, s.email,
              COALESCE(s.supplier_type, 'distributor') as supplier_type,
              COALESCE(s.category, 'General') as category,
              s.business_name, s.gstin, s.state, s.balance,
              COALESCE(s.credit_limit, 0) as credit_limit,
              COALESCE(s.status, 'active') as status,
              COALESCE((SELECT SUM(pi.total_amount - pi.return_amount)
                        FROM purchase_invoices pi
                        WHERE pi.supplier_id = s.id AND pi.business_id = s.business_id AND pi.status = 'confirmed'), 0) as total_purchases,
              COALESCE((SELECT SUM(pi.paid_amount)
                        FROM purchase_invoices pi
                        WHERE pi.supplier_id = s.id AND pi.business_id = s.business_id AND pi.status = 'confirmed'), 0) as total_paid,
              (SELECT MAX(pi.bill_date)
               FROM purchase_invoices pi
               WHERE pi.supplier_id = s.id AND pi.business_id = s.business_id AND pi.status = 'confirmed') as last_purchase_date
       FROM suppliers s
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset) as SupplierListRow[];

  const countsRow = db
    .prepare(
      `SELECT
         COUNT(*) as all_cnt,
         SUM(CASE WHEN COALESCE(status, 'active') = 'active' THEN 1 ELSE 0 END) as active_cnt,
         SUM(CASE WHEN COALESCE(status, 'active') = 'inactive' THEN 1 ELSE 0 END) as inactive_cnt,
         SUM(CASE WHEN balance > 0 THEN 1 ELSE 0 END) as pay_cnt
       FROM suppliers
       WHERE business_id = ?`
    )
    .get(businessId) as {
    all_cnt: number;
    active_cnt: number | null;
    inactive_cnt: number | null;
    pay_cnt: number | null;
  };

  const overdueCntRow = db
    .prepare(
      `SELECT COUNT(DISTINCT supplier_id) as cnt
       FROM purchase_invoices
       WHERE business_id = ? AND supplier_id IS NOT NULL
         AND status = 'confirmed' AND balance_due > 0
         AND due_date IS NOT NULL AND due_date < ?`
    )
    .get(businessId, today) as { cnt: number };

  return {
    items: rows.map((r) => ({ ...r })),
    total,
    page,
    pageSize,
    counts: {
      all: countsRow.all_cnt ?? 0,
      active: countsRow.active_cnt ?? 0,
      inactive: countsRow.inactive_cnt ?? 0,
      payables_due: countsRow.pay_cnt ?? 0,
      overdue: overdueCntRow.cnt ?? 0,
    },
  };
}

export interface CreateSupplierInput {
  name: string;
  supplierType?: string;
  category?: string;
  contactPerson?: string;
  phone?: string;
  altPhone?: string;
  email?: string;
  whatsapp?: string;
  website?: string;
  businessName?: string;
  gstType?: string;
  gstin?: string;
  pan?: string;
  billingAddress?: string;
  shippingAddress?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  country?: string;
  openingBalance?: number;
  openingBalanceType?: "payable" | "advance";
  creditLimit?: number;
  creditPeriodDays?: number;
  paymentTerms?: string;
  preferredPaymentMethod?: string;
  bankAccountHolder?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankBranch?: string;
  notes?: string;
  internalRemarks?: string;
  tags?: string;
  status?: "active" | "inactive";
}

function validateSupplierFields(input: Partial<CreateSupplierInput>) {
  if (input.email && input.email.trim() && !EMAIL_REGEX.test(input.email.trim())) {
    throw new Error("Invalid email address format.");
  }
  if (input.gstin && input.gstin.trim()) {
    if (!GSTIN_REGEX.test(input.gstin.trim().toUpperCase())) {
      throw new Error("Invalid GSTIN format (15-character GSTIN required).");
    }
  }
  if (input.bankIfsc && input.bankIfsc.trim()) {
    if (!IFSC_REGEX.test(input.bankIfsc.trim().toUpperCase())) {
      throw new Error("Invalid IFSC code format.");
    }
  }
  if (input.creditLimit !== undefined && Number(input.creditLimit) < 0) {
    throw new Error("Credit limit cannot be negative.");
  }
  if (input.openingBalance !== undefined && Number(input.openingBalance) < 0) {
    throw new Error("Opening balance cannot be negative.");
  }
}

export function createSupplier(
  businessId: string,
  _userId: string,
  _userName: string,
  input: CreateSupplierInput
) {
  const name = input.name?.trim();
  if (!name) throw new Error("Supplier name is required.");
  validateSupplierFields(input);

  const phone = input.phone?.trim() || null;
  const gstin = input.gstin?.trim().toUpperCase() || null;
  const db = getDb();

  if (phone) {
    const dupPhone = db
      .prepare("SELECT id FROM suppliers WHERE business_id = ? AND phone = ? LIMIT 1")
      .get(businessId, phone);
    if (dupPhone) {
      throw new Error(`A supplier with mobile "${phone}" already exists.`);
    }
  }
  if (gstin) {
    const dupGstin = db
      .prepare("SELECT id FROM suppliers WHERE business_id = ? AND gstin = ? LIMIT 1")
      .get(businessId, gstin);
    if (dupGstin) {
      throw new Error(`A supplier with GSTIN "${gstin}" already exists.`);
    }
  }

  const openingAmt = roundMoney(Math.max(0, Number(input.openingBalance ?? 0)));
  const openingType =
    input.openingBalanceType === "advance" ? "advance" : "payable";
  const initialBalance = openingType === "advance" ? -openingAmt : openingAmt;

  const id = `sup_${crypto.randomUUID()}`;
  let supplierCode = "";

  db.exec("BEGIN");
  try {
    const biz = db
      .prepare(
        "SELECT COALESCE(supplier_prefix, 'SUP') as prefix, COALESCE(next_supplier_seq, 102) as seq FROM businesses WHERE id = ?"
      )
      .get(businessId) as { prefix: string; seq: number };
    supplierCode = `${biz.prefix}-${biz.seq}`;
    db.prepare("UPDATE businesses SET next_supplier_seq = ? WHERE id = ?").run(
      biz.seq + 1,
      businessId
    );

    db.prepare(
      `INSERT INTO suppliers (
         id, business_id, supplier_code, name, supplier_type, category, contact_person,
         phone, alt_phone, email, whatsapp, website, business_name, gst_type, gstin, pan,
         billing_address, shipping_address, city, district, state, pincode, country,
         opening_balance, opening_balance_type, balance, credit_limit, credit_period_days,
         payment_terms, preferred_payment_method, bank_account_holder, bank_name,
         bank_account_number, bank_ifsc, bank_branch, notes, internal_remarks, tags,
         status, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      businessId,
      supplierCode,
      name,
      input.supplierType ?? "distributor",
      input.category?.trim() || "General",
      input.contactPerson?.trim() || null,
      phone,
      input.altPhone?.trim() || null,
      input.email?.trim() || null,
      input.whatsapp?.trim() || null,
      input.website?.trim() || null,
      input.businessName?.trim() || null,
      input.gstType ?? "unregistered",
      gstin,
      input.pan?.trim().toUpperCase() || null,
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
      input.preferredPaymentMethod ?? "bank_transfer",
      input.bankAccountHolder?.trim() || null,
      input.bankName?.trim() || null,
      input.bankAccountNumber?.trim() || null,
      input.bankIfsc?.trim().toUpperCase() || null,
      input.bankBranch?.trim() || null,
      input.notes?.trim() || null,
      input.internalRemarks?.trim() || null,
      input.tags?.trim() || null,
      input.status === "inactive" ? "inactive" : "active"
    );

    if (openingAmt > 0) {
      db.prepare(
        `INSERT INTO supplier_ledger (
           id, business_id, supplier_id, reference_no, entry_type,
           debit, credit, balance_after, notes
         ) VALUES (?, ?, ?, ?, 'purchase', ?, ?, ?, ?)`
      ).run(
        `sl_${crypto.randomUUID()}`,
        businessId,
        id,
        supplierCode,
        openingType === "advance" ? openingAmt : 0,
        openingType === "payable" ? openingAmt : 0,
        initialBalance,
        `Opening Balance (${openingType})`
      );
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name)
       VALUES (?, ?, 'supplier', 'New Supplier', ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, `${name} (${supplierCode})`);

    recordAuditEvent(db, {
      businessId,
      userId: _userId,
      userName: _userName,
      module: "suppliers",
      actionType: "Supplier Created",
      entityType: "supplier",
      entityId: id,
      transactionRef: supplierCode,
      description: `Created supplier ${name} (${supplierCode})`,
      afterState: { name, supplierCode, phone },
      idempotencyKey: `aud:sup:${id}`,
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { id, supplierCode, name };
}

export function updateSupplier(
  businessId: string,
  supplierId: string,
  input: Partial<CreateSupplierInput>
) {
  validateSupplierFields(input);
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM suppliers WHERE id = ? AND business_id = ?")
    .get(supplierId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Supplier not found.");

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
      .prepare("SELECT id FROM suppliers WHERE business_id = ? AND phone = ? AND id != ? LIMIT 1")
      .get(businessId, nextPhone, supplierId);
    if (dup) throw new Error(`Mobile "${nextPhone}" is already in use.`);
  }
  if (nextGstin && nextGstin !== existing.gstin) {
    const dup = db
      .prepare("SELECT id FROM suppliers WHERE business_id = ? AND gstin = ? AND id != ? LIMIT 1")
      .get(businessId, nextGstin, supplierId);
    if (dup) throw new Error(`GSTIN "${nextGstin}" is already in use.`);
  }

  db.prepare(
    `UPDATE suppliers SET
       name = ?, supplier_type = ?, category = ?, contact_person = ?,
       phone = ?, alt_phone = ?, email = ?, whatsapp = ?, website = ?,
       business_name = ?, gst_type = ?, gstin = ?, pan = ?,
       billing_address = ?, shipping_address = ?, city = ?, district = ?, state = ?,
       pincode = ?, country = ?, credit_limit = ?, credit_period_days = ?,
       payment_terms = ?, preferred_payment_method = ?,
       bank_account_holder = ?, bank_name = ?, bank_account_number = ?,
       bank_ifsc = ?, bank_branch = ?, notes = ?, internal_remarks = ?,
       tags = ?, status = ?, updated_at = datetime('now')
     WHERE id = ? AND business_id = ?`
  ).run(
    input.name?.trim() || (existing.name as string),
    input.supplierType || existing.supplier_type || "distributor",
    input.category?.trim() || existing.category || "General",
    input.contactPerson !== undefined
      ? input.contactPerson.trim() || null
      : existing.contact_person,
    nextPhone,
    input.altPhone !== undefined ? input.altPhone.trim() || null : existing.alt_phone,
    input.email !== undefined ? input.email.trim() || null : existing.email,
    input.whatsapp !== undefined ? input.whatsapp.trim() || null : existing.whatsapp,
    input.website !== undefined ? input.website.trim() || null : existing.website,
    input.businessName !== undefined
      ? input.businessName.trim() || null
      : existing.business_name,
    input.gstType || existing.gst_type || "unregistered",
    nextGstin,
    input.pan !== undefined ? input.pan.trim().toUpperCase() || null : existing.pan,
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
    input.preferredPaymentMethod || existing.preferred_payment_method || "bank_transfer",
    input.bankAccountHolder !== undefined
      ? input.bankAccountHolder.trim() || null
      : existing.bank_account_holder,
    input.bankName !== undefined ? input.bankName.trim() || null : existing.bank_name,
    input.bankAccountNumber !== undefined
      ? input.bankAccountNumber.trim() || null
      : existing.bank_account_number,
    input.bankIfsc !== undefined
      ? input.bankIfsc.trim().toUpperCase() || null
      : existing.bank_ifsc,
    input.bankBranch !== undefined
      ? input.bankBranch.trim() || null
      : existing.bank_branch,
    input.notes !== undefined ? input.notes.trim() || null : existing.notes,
    input.internalRemarks !== undefined
      ? input.internalRemarks.trim() || null
      : existing.internal_remarks,
    input.tags !== undefined ? input.tags.trim() || null : existing.tags,
    input.status || existing.status || "active",
    supplierId,
    businessId
  );

  return { ok: true };
}

export function getSupplierDetail(
  businessId: string,
  supplierId: string,
  includeBank: boolean
) {
  const db = getDb();
  const supplier = db
    .prepare("SELECT * FROM suppliers WHERE id = ? AND business_id = ?")
    .get(supplierId, businessId) as Record<string, unknown> | undefined;

  if (!supplier) return null;
  const safeSupplier = { ...supplier };
  if (!includeBank) {
    safeSupplier.bank_account_holder = null;
    safeSupplier.bank_name = null;
    safeSupplier.bank_account_number = null;
    safeSupplier.bank_ifsc = null;
    safeSupplier.bank_branch = null;
  }

  const today = new Date().toISOString().slice(0, 10);

  const purchaseHistory = db
    .prepare(
      `SELECT id, bill_no, supplier_invoice_no, bill_date, due_date, total_amount,
              paid_amount, balance_due, payment_status, status
       FROM purchase_invoices
       WHERE business_id = ? AND supplier_id = ?
       ORDER BY bill_date DESC, created_at DESC`
    )
    .all(businessId, supplierId) as Array<{
    id: string;
    bill_no: string;
    supplier_invoice_no: string | null;
    bill_date: string;
    due_date: string | null;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    payment_status: string;
    status: string;
  }>;

  const payments = db
    .prepare(
      `SELECT pp.id, pp.created_at as payment_date, pp.amount, pp.payment_method,
              pp.source_account as account_name, pp.reference_no, 'confirmed' as status,
              'Multi / Ledger' as bill_no
       FROM supplier_payments pp
       WHERE pp.business_id = ? AND pp.supplier_id = ?
       ORDER BY pp.created_at DESC`
    )
    .all(businessId, supplierId) as Array<Record<string, unknown>>;

  const ledger = db
    .prepare(
      `SELECT id, reference_no, entry_type, debit, credit, balance_after, notes, created_at
       FROM supplier_ledger
       WHERE business_id = ? AND supplier_id = ?
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(businessId, supplierId) as Array<Record<string, unknown>>;

  const products = db
    .prepare(
      `SELECT sp.id, sp.product_id, p.name as product_name, p.sku, p.unit,
              sp.supplier_sku, sp.last_purchase_rate, sp.min_order_qty,
              sp.is_preferred, sp.last_purchase_date
       FROM supplier_products sp
       JOIN products p ON p.id = sp.product_id
       WHERE sp.business_id = ? AND sp.supplier_id = ?
       ORDER BY p.name ASC`
    )
    .all(businessId, supplierId) as Array<Record<string, unknown>>;

  const returns = db
    .prepare(
      `SELECT pr.id, pr.product_name, pr.quantity, pr.refund_amount, pr.reason,
              pr.created_at, pi.bill_no
       FROM purchase_returns pr
       JOIN purchase_invoices pi ON pi.id = pr.purchase_id
       WHERE pr.business_id = ? AND pi.supplier_id = ?
       ORDER BY pr.created_at DESC`
    )
    .all(businessId, supplierId) as Array<Record<string, unknown>>;

  const purchaseOrders = db
    .prepare(
      `SELECT id, po_no, status, order_date, expected_date, total_amount
       FROM purchase_orders
       WHERE business_id = ? AND supplier_id = ?
       ORDER BY created_at DESC`
    )
    .all(businessId, supplierId) as Array<Record<string, unknown>>;

  const totalPurchases = roundMoney(
    purchaseHistory
      .filter((p) => p.status === "confirmed")
      .reduce((acc, p) => acc + p.total_amount, 0)
  );
  const totalPaid = roundMoney(
    purchaseHistory
      .filter((p) => p.status === "confirmed")
      .reduce((acc, p) => acc + p.paid_amount, 0)
  );
  const overdueAmount = roundMoney(
    purchaseHistory
      .filter(
        (p) =>
          p.status === "confirmed" &&
          p.balance_due > 0 &&
          p.due_date &&
          p.due_date < today
      )
      .reduce((acc, p) => acc + p.balance_due, 0)
  );

  const rawBal = Number(supplier.balance ?? 0);
  return {
    supplier: safeSupplier,
    financialSummary: {
      totalPurchases,
      totalPaid,
      outstandingPayable: rawBal > 0 ? roundMoney(rawBal) : 0,
      advanceBalance: rawBal < 0 ? roundMoney(Math.abs(rawBal)) : 0,
      overdueAmount,
      creditLimit: Number(supplier.credit_limit ?? 0),
    },
    purchaseHistory: purchaseHistory.map((p) => ({ ...p })),
    payments: payments.map((p) => ({ ...p })),
    ledger: ledger.map((l) => ({ ...l })),
    products: products.map((p) => ({ ...p })),
    returns: returns.map((r) => ({ ...r })),
    purchaseOrders: purchaseOrders.map((o) => ({ ...o })),
  };
}

export function recordSupplierPayment(
  businessId: string,
  userId: string,
  userName: string,
  input: {
    supplierId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate?: string;
    sourceAccount?: string;
    referenceNo?: string;
    notes?: string;
    allocations?: Array<{ purchaseId: string; amount: number }>;
    idempotencyKey?: string;
  }
) {
  const db = getDb();
  if (input.idempotencyKey) {
    const existing = db
      .prepare(
        "SELECT id, amount, unallocated_amount FROM supplier_payments WHERE business_id = ? AND idempotency_key = ? LIMIT 1"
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

  const sup = db
    .prepare("SELECT id, name, balance FROM suppliers WHERE id = ? AND business_id = ?")
    .get(input.supplierId, businessId) as
    | { id: string; name: string; balance: number }
    | undefined;
  if (!sup) throw new Error("Supplier not found.");

  const totalAmount = roundMoney(Number(input.amount));
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  const paymentDate = input.paymentDate?.trim() || new Date().toISOString().slice(0, 10);
  const sourceAccount =
    input.sourceAccount?.trim() ||
    (input.paymentMethod === "cash" ? "Cash Drawer" : "Primary Bank");
  const paymentId = `spay_${crypto.randomUUID()}`;

  let remainingToAllocate = totalAmount;
  const allocations = Array.isArray(input.allocations) ? input.allocations : [];

  db.exec("BEGIN");
  try {
    for (const alloc of allocations) {
      if (remainingToAllocate <= 0) break;
      const reqAmt = roundMoney(Number(alloc.amount));
      if (reqAmt <= 0) continue;

      const pur = db
        .prepare(
          "SELECT id, bill_no, total_amount, paid_amount, balance_due, status FROM purchase_invoices WHERE id = ? AND business_id = ? AND supplier_id = ?"
        )
        .get(alloc.purchaseId, businessId, sup.id) as
        | {
            id: string;
            bill_no: string;
            total_amount: number;
            paid_amount: number;
            balance_due: number;
            status: string;
          }
        | undefined;

      if (!pur || pur.status !== "confirmed" || pur.balance_due <= 0) continue;

      const applyAmt = roundMoney(
        Math.min(reqAmt, pur.balance_due, remainingToAllocate)
      );
      if (applyAmt <= 0) continue;

      const nextPaid = roundMoney(pur.paid_amount + applyAmt);
      const nextDue = roundMoney(Math.max(0, pur.total_amount - nextPaid));
      const nextStatus = nextDue === 0 ? "paid" : "partially_paid";

      db.prepare(
        "UPDATE purchase_invoices SET paid_amount = ?, balance_due = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
      ).run(nextPaid, nextDue, nextStatus, pur.id, businessId);

      db.prepare(
        `INSERT INTO purchase_payments (
           id, business_id, purchase_id, amount, payment_method, reference_no,
           account_name, status, recorded_by, recorded_by_name
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`
      ).run(
        `ppay_${crypto.randomUUID()}`,
        businessId,
        pur.id,
        applyAmt,
        input.paymentMethod,
        input.referenceNo?.trim() || null,
        sourceAccount,
        userId,
        userName
      );

      remainingToAllocate = roundMoney(remainingToAllocate - applyAmt);
    }

    db.prepare(
      `INSERT INTO supplier_payments (
         id, business_id, supplier_id, amount, unallocated_amount,
         payment_method, source_account, reference_no, payment_date,
         notes, recorded_by, recorded_by_name, idempotency_key
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      paymentId,
      businessId,
      sup.id,
      totalAmount,
      remainingToAllocate,
      input.paymentMethod,
      sourceAccount,
      input.referenceNo?.trim() || null,
      paymentDate,
      input.notes?.trim() || null,
      userId,
      userName,
      input.idempotencyKey ?? null
    );

    const nextBal = roundMoney(sup.balance - totalAmount);
    db.prepare(
      "UPDATE suppliers SET balance = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
    ).run(nextBal, sup.id, businessId);

    db.prepare(
      `INSERT INTO supplier_ledger (
         id, business_id, supplier_id, reference_no, entry_type,
         debit, credit, balance_after, notes
       ) VALUES (?, ?, ?, ?, 'payment', ?, 0, ?, ?)`
    ).run(
      `sl_${crypto.randomUUID()}`,
      businessId,
      sup.id,
      input.referenceNo?.trim() || paymentId.slice(0, 12),
      totalAmount,
      nextBal,
      input.notes?.trim() || `Paid via ${input.paymentMethod}`
    );

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'supplier', 'Supplier Payment', ?, ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, sup.name, totalAmount);

    postPaymentReceiptVoucher(db, {
      businessId,
      kind: "payment",
      sourceType: "supplier_payment",
      sourceId: paymentId,
      referenceNo: input.referenceNo?.trim() || paymentId.slice(0, 12),
      amount: totalAmount,
      date: paymentDate,
      paymentMethod: input.paymentMethod,
      userId,
      userName,
      narration: `Supplier payment to ${sup.name}`,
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

export function linkSupplierProduct(
  businessId: string,
  supplierId: string,
  params: {
    productId: string;
    supplierSku?: string;
    lastPurchaseRate?: number;
    minOrderQty?: number;
    isPreferred?: boolean;
  }
) {
  const db = getDb();
  const prod = db
    .prepare("SELECT id FROM products WHERE id = ? AND business_id = ?")
    .get(params.productId, businessId);
  if (!prod) throw new Error("Product not found.");

  const sup = db
    .prepare("SELECT id FROM suppliers WHERE id = ? AND business_id = ?")
    .get(supplierId, businessId);
  if (!sup) throw new Error("Supplier not found.");

  const existing = db
    .prepare(
      "SELECT id FROM supplier_products WHERE business_id = ? AND supplier_id = ? AND product_id = ?"
    )
    .get(businessId, supplierId, params.productId) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE supplier_products SET
         supplier_sku = ?, last_purchase_rate = ?, min_order_qty = ?, is_preferred = ?
       WHERE id = ?`
    ).run(
      params.supplierSku?.trim() || null,
      Number(params.lastPurchaseRate ?? 0),
      Math.max(1, Math.floor(Number(params.minOrderQty ?? 1))),
      params.isPreferred ? 1 : 0,
      existing.id
    );
    return { id: existing.id };
  }

  const id = `sp_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO supplier_products (
       id, business_id, supplier_id, product_id, supplier_sku,
       last_purchase_rate, min_order_qty, is_preferred
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    businessId,
    supplierId,
    params.productId,
    params.supplierSku?.trim() || null,
    Number(params.lastPurchaseRate ?? 0),
    Math.max(1, Math.floor(Number(params.minOrderQty ?? 1))),
    params.isPreferred ? 1 : 0
  );
  return { id };
}

export function createPurchaseOrder(
  businessId: string,
  userId: string,
  input: {
    supplierId: string;
    expectedDate?: string;
    terms?: string;
    notes?: string;
    status?: "draft" | "pending_approval";
    items: Array<{
      productId?: string;
      name: string;
      unit?: string;
      quantity: number;
      unitRate: number;
      gstRate?: number;
    }>;
  }
) {
  if (!input.supplierId || !Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Supplier and at least one PO item are required.");
  }
  const db = getDb();
  const sup = db
    .prepare("SELECT id, name FROM suppliers WHERE id = ? AND business_id = ?")
    .get(input.supplierId, businessId) as { id: string; name: string } | undefined;
  if (!sup) throw new Error("Supplier not found.");

  const calc = calculateInvoiceTotals({
    items: input.items.map((i) => ({
      quantity: i.quantity,
      unitPrice: i.unitRate,
      gstRate: i.gstRate ?? 18,
    })),
    roundOffEnabled: true,
  });

  const poId = `po_${crypto.randomUUID()}`;
  const orderDate = new Date().toISOString().slice(0, 10);
  let poNo = "";

  db.exec("BEGIN");
  try {
    const biz = db
      .prepare(
        "SELECT COALESCE(po_prefix, 'PO') as prefix, COALESCE(next_po_seq, 201) as seq FROM businesses WHERE id = ?"
      )
      .get(businessId) as { prefix: string; seq: number };
    poNo = `${biz.prefix}-${biz.seq}`;
    db.prepare("UPDATE businesses SET next_po_seq = ? WHERE id = ?").run(
      biz.seq + 1,
      businessId
    );

    db.prepare(
      `INSERT INTO purchase_orders (
         id, business_id, po_no, supplier_id, supplier_name, status,
         order_date, expected_date, subtotal, tax_amount, total_amount,
         terms, notes, created_by, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      poId,
      businessId,
      poNo,
      sup.id,
      sup.name,
      input.status ?? "pending_approval",
      orderDate,
      input.expectedDate || null,
      calc.subtotal,
      calc.taxTotal,
      calc.totalAmount,
      input.terms || null,
      input.notes || null,
      userId
    );

    const ins = db.prepare(
      `INSERT INTO purchase_order_items (
         id, business_id, po_id, product_id, product_name, unit,
         ordered_qty, received_qty, unit_rate, gst_rate, line_total
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    );

    for (let i = 0; i < input.items.length; i++) {
      const it = input.items[i];
      ins.run(
        `poi_${crypto.randomUUID()}`,
        businessId,
        poId,
        it.productId || null,
        it.name,
        it.unit || "pcs",
        it.quantity,
        it.unitRate,
        it.gstRate ?? 18,
        calc.lines[i].lineTotal
      );
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { poId, poNo, totalAmount: calc.totalAmount };
}

export function approvePurchaseOrder(
  businessId: string,
  userId: string,
  poId: string
) {
  const db = getDb();
  const po = db
    .prepare("SELECT id, status FROM purchase_orders WHERE id = ? AND business_id = ?")
    .get(poId, businessId) as { id: string; status: string } | undefined;
  if (!po) throw new Error("Purchase order not found.");

  db.prepare(
    "UPDATE purchase_orders SET status = 'approved', approved_by = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
  ).run(userId, poId, businessId);
  return { ok: true };
}

export function receivePurchaseOrderItems(
  businessId: string,
  userId: string,
  userName: string,
  poId: string,
  itemsToReceive: Array<{ poItemId: string; receiveQty: number }>
) {
  const db = getDb();
  const po = db
    .prepare("SELECT id, po_no, supplier_id, status FROM purchase_orders WHERE id = ? AND business_id = ?")
    .get(poId, businessId) as
    | { id: string; po_no: string; supplier_id: string; status: string }
    | undefined;
  if (!po) throw new Error("Purchase order not found.");
  if (po.status === "cancelled" || po.status === "received") {
    throw new Error(`Cannot receive goods for PO in "${po.status}" status.`);
  }

  const poItems = db
    .prepare("SELECT * FROM purchase_order_items WHERE po_id = ? AND business_id = ?")
    .all(poId, businessId) as Array<{
    id: string;
    product_id: string | null;
    product_name: string;
    unit: string;
    ordered_qty: number;
    received_qty: number;
    unit_rate: number;
    gst_rate: number;
  }>;

  const purchaseLines = [];
  for (const reqItem of itemsToReceive) {
    const match = poItems.find((i) => i.id === reqItem.poItemId);
    if (!match) continue;
    const remaining = match.ordered_qty - match.received_qty;
    const qty = Number(reqItem.receiveQty);
    if (qty <= 0 || qty > remaining) {
      throw new Error(`Invalid receive qty for ${match.product_name}. Remaining: ${remaining}`);
    }
    purchaseLines.push({
      poItemId: match.id,
      productId: match.product_id,
      name: match.product_name,
      unit: match.unit,
      quantity: qty,
      unitRate: match.unit_rate,
      gstRate: match.gst_rate,
    });
  }

  if (purchaseLines.length === 0) {
    throw new Error("No valid items to receive.");
  }

  const purchaseRes = createPurchase(businessId, userId, userName, {
    supplierId: po.supplier_id,
    referenceNo: po.po_no,
    items: purchaseLines.map((l) => ({
      productId: l.productId,
      name: l.name,
      unit: l.unit,
      quantity: l.quantity,
      unitRate: l.unitRate,
      gstRate: l.gstRate,
    })),
    amountPaid: 0,
    status: "confirmed",
  });

  for (const l of purchaseLines) {
    db.prepare(
      "UPDATE purchase_order_items SET received_qty = received_qty + ? WHERE id = ?"
    ).run(l.quantity, l.poItemId);
  }

  const updatedItems = db
    .prepare("SELECT ordered_qty, received_qty FROM purchase_order_items WHERE po_id = ?")
    .all(poId) as Array<{ ordered_qty: number; received_qty: number }>;
  const allReceived = updatedItems.every((i) => i.received_qty >= i.ordered_qty);

  db.prepare(
    "UPDATE purchase_orders SET status = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(allReceived ? "received" : "partially_received", poId);

  return {
    purchaseId: purchaseRes.purchaseId,
    billNo: purchaseRes.billNo,
    poStatus: allReceived ? "received" : "partially_received",
  };
}

export function getSupplierStatement(
  businessId: string,
  supplierId: string,
  startDate: string,
  endDate: string
) {
  const db = getDb();
  const sup = db
    .prepare("SELECT id, name, supplier_code, phone, gstin FROM suppliers WHERE id = ? AND business_id = ?")
    .get(supplierId, businessId) as Record<string, unknown> | undefined;
  if (!sup) return null;

  const priorRow = db
    .prepare(
      `SELECT COALESCE(SUM(credit - debit), 0) as net
       FROM supplier_ledger
       WHERE business_id = ? AND supplier_id = ? AND date(created_at) < date(?)`
    )
    .get(businessId, supplierId, startDate) as { net: number };

  const entries = db
    .prepare(
      `SELECT id, reference_no, entry_type, debit, credit, balance_after, notes, created_at
       FROM supplier_ledger
       WHERE business_id = ? AND supplier_id = ?
         AND date(created_at) BETWEEN date(?) AND date(?)
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(businessId, supplierId, startDate, endDate) as Array<{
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
    supplier: { ...sup },
    startDate,
    endDate,
    openingBalance,
    closingBalance,
    entries: entries.map((e) => ({ ...e })),
  };
}
