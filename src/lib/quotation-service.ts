import crypto from "node:crypto";
import { getDb } from "./db";
import { recordAuditEvent } from "./audit-service";
import {
  calculateInvoiceTotals,
  numberToIndianWords,
  roundMoney,
} from "./sales-calc";
import { createSalesInvoice } from "./sales-service";

export type QuotationStatus =
  | "draft"
  | "sent"
  | "viewed"
  | "accepted"
  | "rejected"
  | "expired"
  | "converted"
  | "cancelled";

export interface QuotationItemInput {
  productId?: string | null;
  productName: string;
  sku?: string;
  hsnCode?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  discountType?: "fixed" | "percent";
  discountValue?: number;
  discountAmount?: number;
  gstRate?: number;
  taxInclusive?: boolean;
}

export interface CreateQuotationInput {
  quotationDate?: string;
  validUntil?: string;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string;
  customerGstin?: string;
  customerAddress?: string;
  isInterstate?: boolean;
  discountType?: "fixed" | "percent";
  discountValue?: number;
  shippingCharges?: number;
  roundOffEnabled?: boolean;
  terms?: string;
  notes?: string;
  items: QuotationItemInput[];
}

function nextQuotationNo(businessId: string): string {
  const db = getDb();
  const yr = new Date().getFullYear();
  const rows = db
    .prepare(
      `SELECT quotation_no FROM sales_quotations WHERE business_id = ? AND quotation_no LIKE ?`
    )
    .all(businessId, `QTN-${yr}-%`) as Array<{ quotation_no: string }>;

  let maxSeq = 0;
  for (const r of rows) {
    const m = r.quotation_no.match(/QTN-\d{4}-(\d+)/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `QTN-${yr}-${String(maxSeq + 1).padStart(4, "0")}`;
}

function computeQuotationPayload(input: CreateQuotationInput) {
  if (!input.customerName?.trim()) throw new Error("Customer name is required.");
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Add at least one item to the quotation.");
  }

  const normalizedItems = input.items.map((it, idx) => {
    const name = (it.productName || "").trim();
    if (!name) throw new Error(`Item #${idx + 1} name is required.`);
    const qty = Number(it.quantity);
    const rate = Number(it.unitPrice);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Item "${name}" quantity must be greater than 0.`);
    }
    if (!Number.isFinite(rate) || rate < 0) {
      throw new Error(`Item "${name}" price cannot be negative.`);
    }
    const gstRate = Math.max(0, Math.min(28, Number(it.gstRate ?? 0)));
    const discType = it.discountType === "percent" ? "percent" : "fixed";
    const discVal = Math.max(0, Number(it.discountValue ?? it.discountAmount ?? 0));
    const gross = roundMoney(qty * rate);
    const discountAmount =
      discType === "percent"
        ? roundMoney((gross * Math.min(100, discVal)) / 100)
        : roundMoney(Math.min(gross, discVal));

    return {
      productId: it.productId || null,
      productName: name,
      sku: it.sku || null,
      hsnCode: it.hsnCode || null,
      unit: it.unit || "pcs",
      quantity: qty,
      unitPrice: rate,
      discountType: discType,
      discountValue: discVal,
      discountAmount,
      gstRate,
      taxInclusive: Boolean(it.taxInclusive),
      sortOrder: idx,
    };
  });

  const calc = calculateInvoiceTotals({
    items: normalizedItems.map((it) => ({
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      discountAmount: it.discountAmount,
      gstRate: it.gstRate,
      taxInclusive: it.taxInclusive,
    })),
    discountType: input.discountType === "percent" ? "percent" : "fixed",
    discountValue: Math.max(0, Number(input.discountValue || 0)),
    shippingCharges: Math.max(0, Number(input.shippingCharges || 0)),
    isInterstate: Boolean(input.isInterstate),
    roundOffEnabled: input.roundOffEnabled !== false,
  });

  const amountInWords = numberToIndianWords(calc.totalAmount);

  return {
    normalizedItems: normalizedItems.map((it, i) => ({
      ...it,
      taxAmount: calc.lines[i].taxAmount,
      lineTotal: calc.lines[i].lineTotal,
    })),
    calc,
    amountInWords,
  };
}

export function listQuotations(
  businessId: string,
  filters?:
    | string
    | {
        status?: string;
        search?: string;
        startDate?: string;
        endDate?: string;
        customerId?: string;
      },
  legacySearch?: string
) {
  const db = getDb();
  const opts =
    typeof filters === "string"
      ? { status: filters, search: legacySearch }
      : filters || {};

  // Auto-mark expired quotations whose valid_until < today
  const todayIso = new Date().toISOString().slice(0, 10);
  db.prepare(
    `UPDATE sales_quotations
     SET status = 'expired', updated_at = datetime('now')
     WHERE business_id = ?
       AND status IN ('draft', 'sent', 'viewed')
       AND valid_until IS NOT NULL
       AND valid_until != ''
       AND valid_until < ?`
  ).run(businessId, todayIso);

  const where = ["business_id = ?"];
  const params: Array<string> = [businessId];
  if (opts.status && opts.status !== "all") {
    where.push("status = ?");
    params.push(opts.status);
  }
  if (opts.customerId && opts.customerId !== "all") {
    where.push("customer_id = ?");
    params.push(opts.customerId);
  }
  if (opts.startDate && opts.endDate) {
    where.push("quotation_date BETWEEN ? AND ?");
    params.push(opts.startDate, opts.endDate);
  }
  if (opts.search?.trim()) {
    const q = `%${opts.search.trim()}%`;
    where.push("(quotation_no LIKE ? OR customer_name LIKE ? OR COALESCE(customer_phone, '') LIKE ?)");
    params.push(q, q, q);
  }
  return db
    .prepare(
      `SELECT * FROM sales_quotations WHERE ${where.join(" AND ")} ORDER BY quotation_date DESC, created_at DESC LIMIT 250`
    )
    .all(...params) as Array<Record<string, unknown>>;
}

export function getQuotationDetails(businessId: string, quotationId: string) {
  const db = getDb();
  const quotation = db
    .prepare("SELECT * FROM sales_quotations WHERE id = ? AND business_id = ?")
    .get(quotationId, businessId) as Record<string, unknown> | undefined;
  if (!quotation) return null;
  const items = db
    .prepare(
      `SELECT * FROM sales_quotation_items
       WHERE quotation_id = ? AND business_id = ?
       ORDER BY sort_order ASC, rowid ASC`
    )
    .all(quotationId, businessId) as Array<Record<string, unknown>>;
  const business = db
    .prepare("SELECT name, gstin, address, phone, email FROM businesses WHERE id = ?")
    .get(businessId) as Record<string, unknown> | undefined;
  return { quotation, items, business: business || null };
}

export function createQuotation(
  businessId: string,
  userId: string,
  userName: string,
  input: CreateQuotationInput
) {
  const db = getDb();
  const { normalizedItems, calc, amountInWords } = computeQuotationPayload(input);
  const id = `qtn_${crypto.randomUUID()}`;
  const quotationNo = nextQuotationNo(businessId);
  const quotationDate = input.quotationDate || new Date().toISOString().slice(0, 10);

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `INSERT INTO sales_quotations (
         id, business_id, quotation_no, quotation_date, valid_until, customer_id, customer_name,
         customer_phone, customer_gstin, customer_address, status, subtotal, discount_type,
         discount_value, discount_amount, tax_amount, shipping_charges, total_amount,
         is_interstate, cgst_amount, sgst_amount, igst_amount, round_off, round_off_enabled,
         amount_in_words, terms, notes, created_by, created_by_name
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      businessId,
      quotationNo,
      quotationDate,
      input.validUntil || null,
      input.customerId || null,
      input.customerName.trim(),
      input.customerPhone || null,
      input.customerGstin || null,
      input.customerAddress || null,
      calc.subtotal,
      input.discountType === "percent" ? "percent" : "fixed",
      Math.max(0, Number(input.discountValue || 0)),
      roundMoney(calc.itemDiscountTotal + calc.billDiscountAmount),
      calc.taxTotal,
      calc.shippingCharges,
      calc.totalAmount,
      input.isInterstate ? 1 : 0,
      calc.cgstAmount,
      calc.sgstAmount,
      calc.igstAmount,
      calc.roundOff,
      input.roundOffEnabled !== false ? 1 : 0,
      amountInWords,
      input.terms || null,
      input.notes || null,
      userId,
      userName
    );

    const insItem = db.prepare(
      `INSERT INTO sales_quotation_items (
         id, business_id, quotation_id, product_id, product_name, sku, hsn_code, unit,
         quantity, unit_price, discount_type, discount_value, discount_amount, gst_rate,
         tax_inclusive, tax_amount, line_total, sort_order
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of normalizedItems) {
      insItem.run(
        `qi_${crypto.randomUUID()}`,
        businessId,
        id,
        it.productId,
        it.productName,
        it.sku,
        it.hsnCode,
        it.unit,
        it.quantity,
        it.unitPrice,
        it.discountType,
        it.discountValue,
        it.discountAmount,
        it.gstRate,
        it.taxInclusive ? 1 : 0,
        it.taxAmount,
        it.lineTotal,
        it.sortOrder
      );
    }

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      module: "sales",
      actionType: "quotation_created",
      entityType: "sales_quotation",
      entityId: id,
      transactionRef: quotationNo,
      description: `Created quotation ${quotationNo} for ${input.customerName} (₹${calc.totalAmount})`,
    });
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return getQuotationDetails(businessId, id);
}

export function updateQuotation(
  businessId: string,
  userId: string,
  userName: string,
  quotationId: string,
  input: CreateQuotationInput
) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM sales_quotations WHERE id = ? AND business_id = ?")
    .get(quotationId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Quotation not found.");
  if (existing.status === "converted") {
    throw new Error("Converted quotations cannot be edited.");
  }

  const { normalizedItems, calc, amountInWords } = computeQuotationPayload(input);
  const quotationDate = input.quotationDate || String(existing.quotation_date);

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `UPDATE sales_quotations SET
         quotation_date = ?, valid_until = ?, customer_id = ?, customer_name = ?,
         customer_phone = ?, customer_gstin = ?, customer_address = ?,
         subtotal = ?, discount_type = ?, discount_value = ?, discount_amount = ?,
         tax_amount = ?, shipping_charges = ?, total_amount = ?,
         is_interstate = ?, cgst_amount = ?, sgst_amount = ?, igst_amount = ?,
         round_off = ?, round_off_enabled = ?, amount_in_words = ?,
         terms = ?, notes = ?, updated_at = datetime('now')
       WHERE id = ? AND business_id = ?`
    ).run(
      quotationDate,
      input.validUntil || null,
      input.customerId || null,
      input.customerName.trim(),
      input.customerPhone || null,
      input.customerGstin || null,
      input.customerAddress || null,
      calc.subtotal,
      input.discountType === "percent" ? "percent" : "fixed",
      Math.max(0, Number(input.discountValue || 0)),
      roundMoney(calc.itemDiscountTotal + calc.billDiscountAmount),
      calc.taxTotal,
      calc.shippingCharges,
      calc.totalAmount,
      input.isInterstate ? 1 : 0,
      calc.cgstAmount,
      calc.sgstAmount,
      calc.igstAmount,
      calc.roundOff,
      input.roundOffEnabled !== false ? 1 : 0,
      amountInWords,
      input.terms || null,
      input.notes || null,
      quotationId,
      businessId
    );

    db.prepare("DELETE FROM sales_quotation_items WHERE quotation_id = ? AND business_id = ?").run(
      quotationId,
      businessId
    );

    const insItem = db.prepare(
      `INSERT INTO sales_quotation_items (
         id, business_id, quotation_id, product_id, product_name, sku, hsn_code, unit,
         quantity, unit_price, discount_type, discount_value, discount_amount, gst_rate,
         tax_inclusive, tax_amount, line_total, sort_order
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of normalizedItems) {
      insItem.run(
        `qi_${crypto.randomUUID()}`,
        businessId,
        quotationId,
        it.productId,
        it.productName,
        it.sku,
        it.hsnCode,
        it.unit,
        it.quantity,
        it.unitPrice,
        it.discountType,
        it.discountValue,
        it.discountAmount,
        it.gstRate,
        it.taxInclusive ? 1 : 0,
        it.taxAmount,
        it.lineTotal,
        it.sortOrder
      );
    }

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      module: "sales",
      actionType: "quotation_updated",
      entityType: "sales_quotation",
      entityId: quotationId,
      transactionRef: String(existing.quotation_no),
      description: `Updated quotation ${String(existing.quotation_no)} (₹${calc.totalAmount})`,
    });
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return getQuotationDetails(businessId, quotationId);
}

export function duplicateQuotation(
  businessId: string,
  userId: string,
  userName: string,
  quotationId: string
) {
  const detail = getQuotationDetails(businessId, quotationId);
  if (!detail) throw new Error("Quotation not found.");
  const q = detail.quotation;
  return createQuotation(businessId, userId, userName, {
    quotationDate: new Date().toISOString().slice(0, 10),
    validUntil: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    customerId: (q.customer_id as string | null) ?? undefined,
    customerName: String(q.customer_name),
    customerPhone: (q.customer_phone as string | null) ?? undefined,
    customerGstin: (q.customer_gstin as string | null) ?? undefined,
    customerAddress: (q.customer_address as string | null) ?? undefined,
    isInterstate: Boolean(q.is_interstate),
    discountType: (q.discount_type as "fixed" | "percent") || "fixed",
    discountValue: Number(q.discount_value || 0),
    shippingCharges: Number(q.shipping_charges || 0),
    roundOffEnabled: Boolean(q.round_off_enabled ?? 1),
    terms: (q.terms as string | null) ?? undefined,
    notes: (q.notes as string | null) ?? undefined,
    items: detail.items.map((it) => ({
      productId: (it.product_id as string | null) ?? undefined,
      productName: String(it.product_name),
      sku: (it.sku as string | null) ?? undefined,
      hsnCode: (it.hsn_code as string | null) ?? undefined,
      unit: String(it.unit || "pcs"),
      quantity: Number(it.quantity || 1),
      unitPrice: Number(it.unit_price || 0),
      discountType: (it.discount_type as "fixed" | "percent") || "fixed",
      discountValue: Number(it.discount_value ?? it.discount_amount ?? 0),
      discountAmount: Number(it.discount_amount || 0),
      gstRate: Number(it.gst_rate || 0),
      taxInclusive: Boolean(it.tax_inclusive),
    })),
  });
}

export function deleteQuotation(
  businessId: string,
  userId: string,
  userName: string,
  quotationId: string
) {
  const db = getDb();
  const existing = db
    .prepare("SELECT quotation_no, status FROM sales_quotations WHERE id = ? AND business_id = ?")
    .get(quotationId, businessId) as { quotation_no: string; status: string } | undefined;
  if (!existing) throw new Error("Quotation not found.");
  if (existing.status === "converted") {
    throw new Error("Converted quotations cannot be deleted.");
  }

  db.prepare("DELETE FROM sales_quotations WHERE id = ? AND business_id = ?").run(
    quotationId,
    businessId
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    module: "sales",
    actionType: "quotation_deleted",
    entityType: "sales_quotation",
    entityId: quotationId,
    transactionRef: existing.quotation_no,
    description: `Deleted quotation ${existing.quotation_no}`,
  });

  return true;
}

export function updateQuotationStatus(
  businessId: string,
  userId: string,
  userName: string,
  quotationId: string,
  status: QuotationStatus
) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM sales_quotations WHERE id = ? AND business_id = ?")
    .get(quotationId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Quotation not found.");
  if (existing.status === "converted") {
    throw new Error("Converted quotation status cannot be changed.");
  }
  db.prepare(
    `UPDATE sales_quotations SET status = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?`
  ).run(status, quotationId, businessId);

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    module: "sales",
    actionType: "quotation_status_updated",
    entityType: "sales_quotation",
    entityId: quotationId,
    transactionRef: String(existing.quotation_no),
    description: `Updated quotation ${String(existing.quotation_no)} status to ${status}`,
  });

  return getQuotationDetails(businessId, quotationId);
}

export function convertQuotationToInvoice(
  businessId: string,
  userId: string,
  userName: string,
  quotationId: string,
  paymentMethod: "cash" | "upi" | "card" | "bank_transfer" | "credit" = "credit",
  amountReceived = 0
) {
  const db = getDb();
  const detail = getQuotationDetails(businessId, quotationId);
  if (!detail) throw new Error("Quotation not found.");
  const q = detail.quotation;
  if (q.status === "converted" || q.converted_invoice_id) {
    throw new Error(
      `Quotation ${String(q.quotation_no)} is already converted to ${String(q.converted_invoice_no)}.`
    );
  }
  if (q.status === "cancelled" || q.status === "rejected" || q.status === "expired") {
    throw new Error(`Cannot convert a ${String(q.status)} quotation.`);
  }

  // Revalidate catalog product existence & available stock before posting invoice
  for (const it of detail.items) {
    if (it.product_id) {
      const prod = db
        .prepare("SELECT id, name, stock_qty, is_active FROM products WHERE id = ? AND business_id = ?")
        .get(String(it.product_id), businessId) as
        | { id: string; name: string; stock_qty: number; is_active: number }
        | undefined;
      if (!prod || !prod.is_active) {
        throw new Error(`Product "${String(it.product_name)}" is no longer active.`);
      }
      if (Number(prod.stock_qty) < Number(it.quantity)) {
        throw new Error(
          `Insufficient stock for "${prod.name}": available ${prod.stock_qty}, required ${Number(it.quantity)}.`
        );
      }
    }
  }

  const saleResult = createSalesInvoice(
    businessId,
    userId,
    userName,
    {
      customerId: (q.customer_id as string | null) ?? undefined,
      customerName: String(q.customer_name),
      customerPhone: (q.customer_phone as string | null) ?? undefined,
      customerGstin: (q.customer_gstin as string | null) ?? undefined,
      customerAddress: (q.customer_address as string | null) ?? undefined,
      isInterstate: Boolean(q.is_interstate),
      discountType: (q.discount_type as "fixed" | "percent") || "fixed",
      discountValue: Number(q.discount_value || 0),
      shippingCharges: Number(q.shipping_charges || 0),
      paymentMethod: paymentMethod === "credit" ? "cash" : paymentMethod,
      amountReceived: paymentMethod === "credit" ? 0 : amountReceived,
      paymentReference: `Converted from Quotation ${String(q.quotation_no)}`,
      idempotencyKey: `qtn_conv_${quotationId}`,
      items: detail.items.map((it) => ({
        productId: (it.product_id as string | null) ?? undefined,
        name: String(it.product_name),
        sku: (it.sku as string | null) ?? undefined,
        hsnCode: (it.hsn_code as string | null) ?? undefined,
        unit: String(it.unit || "pcs"),
        quantity: Number(it.quantity || 1),
        unitPrice: Number(it.unit_price || 0),
        discountAmount: Number(it.discount_amount || 0),
        gstRate: Number(it.gst_rate || 0),
        taxInclusive: Boolean(it.tax_inclusive),
        isCustom: !it.product_id,
      })),
    },
    { canDiscount: true, canPriceOverride: true }
  );

  db.prepare(
    `UPDATE sales_quotations
     SET status = 'converted',
         converted_invoice_id = ?,
         converted_invoice_no = ?,
         converted_at = datetime('now'),
         updated_at = datetime('now')
     WHERE id = ? AND business_id = ?`
  ).run(saleResult.invoiceId, saleResult.invoiceNo, quotationId, businessId);

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    module: "sales",
    actionType: "quotation_converted",
    entityType: "sales_quotation",
    entityId: quotationId,
    transactionRef: `${String(q.quotation_no)} -> ${saleResult.invoiceNo}`,
    description: `Converted quotation ${String(q.quotation_no)} into invoice ${saleResult.invoiceNo}`,
  });

  return {
    quotation: getQuotationDetails(businessId, quotationId),
    invoice: saleResult,
  };
}
