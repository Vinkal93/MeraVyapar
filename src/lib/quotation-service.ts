import crypto from "node:crypto";
import { getDb } from "./db";
import { recordAuditEvent } from "./audit-service";
import { roundMoney } from "./sales-calc";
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
  discountAmount?: number;
  gstRate?: number;
}

export interface CreateQuotationInput {
  quotationDate?: string;
  validUntil?: string;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string;
  customerGstin?: string;
  customerAddress?: string;
  discountType?: "fixed" | "percent";
  discountValue?: number;
  shippingCharges?: number;
  terms?: string;
  notes?: string;
  items: QuotationItemInput[];
}

function nextQuotationNo(businessId: string): string {
  const db = getDb();
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM sales_quotations WHERE business_id = ?")
    .get(businessId) as { cnt: number };
  const seq = Number(row.cnt || 0) + 1;
  const yr = new Date().getFullYear();
  return `QTN-${yr}-${String(seq).padStart(4, "0")}`;
}

export function listQuotations(businessId: string, status?: string, search?: string) {
  const db = getDb();
  const where = ["business_id = ?"];
  const params: Array<string> = [businessId];
  if (status && status !== "all") {
    where.push("status = ?");
    params.push(status);
  }
  if (search?.trim()) {
    const q = `%${search.trim()}%`;
    where.push("(quotation_no LIKE ? OR customer_name LIKE ?)");
    params.push(q, q);
  }
  return db
    .prepare(
      `SELECT * FROM sales_quotations WHERE ${where.join(" AND ")} ORDER BY quotation_date DESC, created_at DESC LIMIT 200`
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
    .prepare("SELECT * FROM sales_quotation_items WHERE quotation_id = ? AND business_id = ?")
    .all(quotationId, businessId) as Array<Record<string, unknown>>;
  return { quotation, items };
}

export function createQuotation(
  businessId: string,
  userId: string,
  userName: string,
  input: CreateQuotationInput
) {
  if (!input.customerName?.trim()) throw new Error("Customer name is required.");
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Add at least one item to the quotation.");
  }

  const db = getDb();
  const id = `qtn_${crypto.randomUUID()}`;
  const quotationNo = nextQuotationNo(businessId);
  const quotationDate = input.quotationDate || new Date().toISOString().slice(0, 10);

  let subtotal = 0;
  let totalTax = 0;

  const computedItems = input.items.map((it) => {
    const qty = Math.max(0.001, Number(it.quantity || 1));
    const rate = Math.max(0, Number(it.unitPrice || 0));
    const itemDisc = Math.max(0, Number(it.discountAmount || 0));
    const gstRate = Math.max(0, Number(it.gstRate || 0));
    const taxable = Math.max(0, roundMoney(qty * rate - itemDisc));
    const taxAmount = roundMoney((taxable * gstRate) / 100);
    const lineTotal = roundMoney(taxable + taxAmount);
    subtotal += taxable;
    totalTax += taxAmount;
    return {
      ...it,
      qty,
      rate,
      itemDisc,
      gstRate,
      taxAmount,
      lineTotal,
    };
  });

  subtotal = roundMoney(subtotal);
  totalTax = roundMoney(totalTax);
  const discType = input.discountType === "percent" ? "percent" : "fixed";
  const discVal = Math.max(0, Number(input.discountValue || 0));
  const discountAmount =
    discType === "percent"
      ? roundMoney((subtotal * Math.min(100, discVal)) / 100)
      : roundMoney(Math.min(subtotal, discVal));
  const shipping = Math.max(0, Number(input.shippingCharges || 0));
  const totalAmount = roundMoney(Math.max(0, subtotal - discountAmount + totalTax + shipping));

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `INSERT INTO sales_quotations (
         id, business_id, quotation_no, quotation_date, valid_until, customer_id, customer_name,
         customer_phone, customer_gstin, customer_address, status, subtotal, discount_type,
         discount_value, discount_amount, tax_amount, shipping_charges, total_amount, terms, notes,
         created_by, created_by_name
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      subtotal,
      discType,
      discVal,
      discountAmount,
      totalTax,
      shipping,
      totalAmount,
      input.terms || null,
      input.notes || null,
      userId,
      userName
    );

    const insItem = db.prepare(
      `INSERT INTO sales_quotation_items (
         id, business_id, quotation_id, product_id, product_name, sku, hsn_code, unit,
         quantity, unit_price, discount_amount, gst_rate, tax_amount, line_total
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of computedItems) {
      insItem.run(
        `qi_${crypto.randomUUID()}`,
        businessId,
        id,
        it.productId || null,
        it.productName,
        it.sku || null,
        it.hsnCode || null,
        it.unit || "pcs",
        it.qty,
        it.rate,
        it.itemDisc,
        it.gstRate,
        it.taxAmount,
        it.lineTotal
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
      description: `Created quotation ${quotationNo} for ${input.customerName} (₹${totalAmount})`,
    });
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return getQuotationDetails(businessId, id);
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
    throw new Error(`Quotation ${String(q.quotation_no)} is already converted to ${String(q.converted_invoice_no)}.`);
  }
  if (q.status === "cancelled" || q.status === "rejected" || q.status === "expired") {
    throw new Error(`Cannot convert a ${String(q.status)} quotation.`);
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
      discountType: (q.discount_type as "fixed" | "percent") || "fixed",
      discountValue: Number(q.discount_value || 0),
      shippingCharges: Number(q.shipping_charges || 0),
      paymentMethod,
      amountReceived,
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
