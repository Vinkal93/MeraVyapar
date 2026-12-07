import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  postPaymentReceiptVoucher,
  postPurchaseAccounting,
  postReturnAccounting,
  reverseLinkedVouchers,
} from "./accounting-integration";
import { recordAuditEvent } from "./audit-service";
import { getDb } from "./db";
import { convertToBaseUnit } from "./unit-conversion-service";
import {
  calcPctChange,
  type DateRangePreset,
  resolveDateBounds,
} from "./dashboard-service";
import {
  applyStockMovement,
  reverseTransactionMovements,
} from "./inventory-service";
import { calculateInvoiceTotals, roundMoney } from "./sales-calc";
import type { PaymentMethod } from "./sales-service";

export interface PurchaseSummary {
  totalPurchases: number;
  purchasesChangePct: number | null;
  totalBills: number;
  billsChangePct: number | null;
  pendingPayments: number;
  totalSuppliers: number;
}

function queryPurchasePeriodStats(businessId: string, start: string, end: string) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
         COALESCE(SUM(total_amount - return_amount), 0) as net_purchases,
         COUNT(*) as bill_count
       FROM purchase_invoices
       WHERE business_id = ?
         AND status = 'confirmed'
         AND bill_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as {
    net_purchases: number;
    bill_count: number;
  };
  return {
    netPurchases: roundMoney(row.net_purchases),
    billCount: row.bill_count,
  };
}

export function getPurchaseSummary(
  businessId: string,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): PurchaseSummary {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const cur = queryPurchasePeriodStats(businessId, bounds.start, bounds.end);
  const prev = queryPurchasePeriodStats(businessId, bounds.prevStart, bounds.prevEnd);

  const db = getDb();
  const pendingRow = db
    .prepare(
      `SELECT COALESCE(SUM(balance_due), 0) as pending
       FROM purchase_invoices
       WHERE business_id = ? AND status = 'confirmed' AND balance_due > 0`
    )
    .get(businessId) as { pending: number };

  const supRow = db
    .prepare("SELECT COUNT(*) as cnt FROM suppliers WHERE business_id = ?")
    .get(businessId) as { cnt: number };

  return {
    totalPurchases: cur.netPurchases,
    purchasesChangePct: calcPctChange(cur.netPurchases, prev.netPurchases),
    totalBills: cur.billCount,
    billsChangePct: calcPctChange(cur.billCount, prev.billCount),
    pendingPayments: roundMoney(pendingRow.pending),
    totalSuppliers: supRow.cnt,
  };
}

export type PurchaseTab =
  | "all"
  | "paid"
  | "unpaid"
  | "partially_paid"
  | "draft"
  | "returns";

export interface PurchaseBillRow {
  id: string;
  bill_no: string;
  bill_date: string;
  supplier_id: string | null;
  supplier_name: string;
  supplier_invoice_no: string | null;
  status: string;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  return_amount: number;
  payment_status: string;
  item_count: number;
}

export function getPurchaseBills(
  businessId: string,
  filters: {
    tab?: PurchaseTab;
    q?: string;
    preset?: DateRangePreset;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
  } = {}
) {
  const db = getDb();
  const where: string[] = ["p.business_id = ?"];
  const params: Array<string | number> = [businessId];

  if (filters.preset) {
    const bounds = resolveDateBounds(
      filters.preset,
      filters.startDate,
      filters.endDate
    );
    where.push("p.bill_date BETWEEN ? AND ?");
    params.push(bounds.start, bounds.end);
  }

  if (filters.q && filters.q.trim()) {
    const like = `%${filters.q.trim()}%`;
    where.push(
      "(p.bill_no LIKE ? OR p.supplier_name LIKE ? OR COALESCE(p.supplier_invoice_no, '') LIKE ?)"
    );
    params.push(like, like, like);
  }

  const tab = filters.tab ?? "all";
  if (tab === "draft") {
    where.push("p.status = 'draft'");
  } else if (tab === "paid") {
    where.push("p.status = 'confirmed' AND p.payment_status = 'paid'");
  } else if (tab === "unpaid") {
    where.push("p.status = 'confirmed' AND p.payment_status = 'unpaid'");
  } else if (tab === "partially_paid") {
    where.push("p.status = 'confirmed' AND p.payment_status = 'partially_paid'");
  } else if (tab === "returns") {
    where.push("p.return_amount > 0");
  } else {
    where.push("p.status != 'cancelled'");
  }

  const whereSql = where.join(" AND ");
  const countRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM purchase_invoices p WHERE ${whereSql}`)
    .get(...params) as { cnt: number };

  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 10));
  const total = countRow.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, filters.page ?? 1));
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT p.id, p.bill_no, p.bill_date, p.supplier_id, p.supplier_name,
              p.supplier_invoice_no, p.status,
              COALESCE(p.subtotal, p.total_amount) as subtotal,
              COALESCE(p.tax_amount, 0) as tax_amount,
              COALESCE(p.discount_amount, 0) as discount_amount,
              p.total_amount, COALESCE(p.paid_amount, 0) as paid_amount,
              COALESCE(p.balance_due, 0) as balance_due,
              COALESCE(p.return_amount, 0) as return_amount,
              COALESCE(p.payment_status, 'paid') as payment_status,
              (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) as item_count
       FROM purchase_invoices p
       WHERE ${whereSql}
       ORDER BY p.bill_date DESC, p.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset) as PurchaseBillRow[];

  const tabCounts = db
    .prepare(
      `SELECT
         SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) as all_cnt,
         SUM(CASE WHEN status = 'confirmed' AND payment_status = 'paid' THEN 1 ELSE 0 END) as paid_cnt,
         SUM(CASE WHEN status = 'confirmed' AND payment_status = 'unpaid' THEN 1 ELSE 0 END) as unpaid_cnt,
         SUM(CASE WHEN status = 'confirmed' AND payment_status = 'partially_paid' THEN 1 ELSE 0 END) as partial_cnt,
         SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft_cnt,
         SUM(CASE WHEN return_amount > 0 THEN 1 ELSE 0 END) as returns_cnt
       FROM purchase_invoices
       WHERE business_id = ?`
    )
    .get(businessId) as {
    all_cnt: number | null;
    paid_cnt: number | null;
    unpaid_cnt: number | null;
    partial_cnt: number | null;
    draft_cnt: number | null;
    returns_cnt: number | null;
  };

  return {
    items: rows.map((r) => ({ ...r })),
    total,
    page,
    pageSize,
    counts: {
      all: tabCounts.all_cnt ?? 0,
      paid: tabCounts.paid_cnt ?? 0,
      unpaid: tabCounts.unpaid_cnt ?? 0,
      partially_paid: tabCounts.partial_cnt ?? 0,
      draft: tabCounts.draft_cnt ?? 0,
      returns: tabCounts.returns_cnt ?? 0,
    },
  };
}

export interface PurchaseItemInput {
  productId?: string | null;
  name: string;
  sku?: string;
  hsnCode?: string;
  unit?: string;
  quantity: number;
  unitRate: number;
  discountAmount?: number;
  gstRate?: number;
}

export interface CreatePurchaseInput {
  supplierId: string;
  supplierInvoiceNo?: string;
  referenceNo?: string;
  billDate?: string;
  dueDate?: string;
  items: PurchaseItemInput[];
  discountType?: "fixed" | "percent";
  discountValue?: number;
  shippingCharges?: number;
  isInterstate?: boolean;
  paymentMethod?: PaymentMethod;
  paymentAccountId?: string | null;
  accountName?: string;
  amountPaid?: number;
  paymentReference?: string;
  status?: "confirmed" | "draft";
  idempotencyKey?: string;
}

function recordSupplierLedger(
  db: DatabaseSync,
  params: {
    businessId: string;
    supplierId: string;
    purchaseId: string;
    referenceNo: string;
    entryType: "purchase" | "payment" | "return" | "reversal";
    debit: number;
    credit: number;
    notes?: string;
  }
) {
  const sup = db
    .prepare("SELECT balance FROM suppliers WHERE id = ? AND business_id = ?")
    .get(params.supplierId, params.businessId) as { balance: number } | undefined;
  if (!sup) return;

  // Credit increases payable (purchase), Debit decreases payable (payment/return/reversal)
  const nextBalance = roundMoney(sup.balance + params.credit - params.debit);
  db.prepare("UPDATE suppliers SET balance = ? WHERE id = ? AND business_id = ?").run(
    nextBalance,
    params.supplierId,
    params.businessId
  );

  db.prepare(
    `INSERT INTO supplier_ledger (
       id, business_id, supplier_id, purchase_id, reference_no,
       entry_type, debit, credit, balance_after, notes
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `sl_${crypto.randomUUID()}`,
    params.businessId,
    params.supplierId,
    params.purchaseId,
    params.referenceNo,
    params.entryType,
    params.debit,
    params.credit,
    nextBalance,
    params.notes ?? null
  );
}

export function createPurchase(
  businessId: string,
  userId: string,
  userName: string,
  input: CreatePurchaseInput
) {
  if (!input.supplierId) {
    throw new Error("Please select a supplier.");
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Add at least one item to the purchase.");
  }

  const db = getDb();

  if (input.idempotencyKey) {
    const existing = db
      .prepare(
        "SELECT id, bill_no, total_amount FROM purchase_invoices WHERE business_id = ? AND idempotency_key = ? LIMIT 1"
      )
      .get(businessId, input.idempotencyKey) as
      | { id: string; bill_no: string; total_amount: number }
      | undefined;
    if (existing) {
      return {
        purchaseId: existing.id,
        billNo: existing.bill_no,
        totalAmount: existing.total_amount,
        idempotentHit: true,
      };
    }
  }

  const supplier = db
    .prepare(
      "SELECT id, name, phone, gstin, address, state FROM suppliers WHERE id = ? AND business_id = ?"
    )
    .get(input.supplierId, businessId) as
    | {
        id: string;
        name: string;
        phone: string | null;
        gstin: string | null;
        address: string | null;
        state: string | null;
      }
    | undefined;

  if (!supplier) throw new Error("Selected supplier not found.");

  const supInvNo = input.supplierInvoiceNo?.trim() || null;
  if (supInvNo) {
    const dupSupInv = db
      .prepare(
        "SELECT id FROM purchase_invoices WHERE business_id = ? AND supplier_id = ? AND supplier_invoice_no = ? AND status != 'cancelled' LIMIT 1"
      )
      .get(businessId, supplier.id, supInvNo);
    if (dupSupInv) {
      throw new Error(
        `Supplier invoice number "${supInvNo}" already exists for ${supplier.name}.`
      );
    }
  }

  const resolvedLines = input.items.map((item) => {
    const qty = Number(item.quantity);
    const rate = Number(item.unitRate);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Invalid purchase quantity for "${item.name}".`);
    }
    if (!Number.isFinite(rate) || rate < 0) {
      throw new Error(`Invalid purchase rate for "${item.name}".`);
    }
    return {
      productId: item.productId || null,
      name: item.name.trim(),
      sku: item.sku?.trim() || null,
      hsnCode: item.hsnCode?.trim() || null,
      unit: item.unit?.trim() || "pcs",
      quantity: qty,
      unitRate: rate,
      discountAmount: Math.max(0, Number(item.discountAmount ?? 0)),
      gstRate: Math.max(0, Number(item.gstRate ?? 18)),
    };
  });

  const biz = db
    .prepare(
      `SELECT COALESCE(purchase_prefix, 'PUR') as prefix,
              COALESCE(next_purchase_seq, 503) as seq,
              COALESCE(round_off_enabled, 1) as round_off_enabled
       FROM businesses WHERE id = ?`
    )
    .get(businessId) as { prefix: string; seq: number; round_off_enabled: number };

  const calc = calculateInvoiceTotals({
    items: resolvedLines.map((l) => ({
      quantity: l.quantity,
      unitPrice: l.unitRate,
      discountAmount: l.discountAmount,
      gstRate: l.gstRate,
      taxInclusive: false,
    })),
    discountType: input.discountType ?? "fixed",
    discountValue: input.discountValue ?? 0,
    shippingCharges: input.shippingCharges ?? 0,
    isInterstate: Boolean(input.isInterstate),
    roundOffEnabled: Boolean(biz.round_off_enabled),
  });

  const isDraft = input.status === "draft";
  const amountPaid = isDraft
    ? 0
    : Math.min(calc.totalAmount, Math.max(0, roundMoney(Number(input.amountPaid ?? 0))));
  const balanceDue = roundMoney(Math.max(0, calc.totalAmount - amountPaid));
  const paymentStatus = isDraft
    ? "unpaid"
    : balanceDue === 0
      ? "paid"
      : amountPaid > 0
        ? "partially_paid"
        : "unpaid";

  const purchaseId = `pur_${crypto.randomUUID()}`;
  const billDate = input.billDate?.trim() || new Date().toISOString().slice(0, 10);
  let billNo = "";

  db.exec("BEGIN");
  try {
    const seqRow = db
      .prepare("SELECT COALESCE(next_purchase_seq, 503) as seq FROM businesses WHERE id = ?")
      .get(businessId) as { seq: number };
    billNo = `${biz.prefix}-${seqRow.seq}`;
    db.prepare("UPDATE businesses SET next_purchase_seq = ? WHERE id = ?").run(
      seqRow.seq + 1,
      businessId
    );

    db.prepare(
      `INSERT INTO purchase_invoices (
         id, business_id, bill_no, supplier_id, supplier_name, supplier_phone,
         supplier_gstin, supplier_address, supplier_state, supplier_invoice_no,
         reference_no, status, subtotal, discount_type, discount_value, discount_amount,
         shipping_charges, cgst_amount, sgst_amount, igst_amount, tax_amount,
         round_off, return_amount, total_amount, paid_amount, balance_due,
         payment_status, is_interstate, bill_date, due_date, idempotency_key,
         created_by, created_by_name, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      purchaseId,
      businessId,
      billNo,
      supplier.id,
      supplier.name,
      supplier.phone,
      supplier.gstin,
      supplier.address,
      supplier.state,
      supInvNo,
      input.referenceNo?.trim() || null,
      isDraft ? "draft" : "confirmed",
      calc.subtotal,
      input.discountType ?? "fixed",
      input.discountValue ?? 0,
      roundMoney(calc.itemDiscountTotal + calc.billDiscountAmount),
      calc.shippingCharges,
      calc.cgstAmount,
      calc.sgstAmount,
      calc.igstAmount,
      calc.taxTotal,
      calc.roundOff,
      calc.totalAmount,
      amountPaid,
      balanceDue,
      paymentStatus,
      input.isInterstate ? 1 : 0,
      billDate,
      input.dueDate?.trim() || null,
      input.idempotencyKey ?? null,
      userId,
      userName
    );

    const insertItem = db.prepare(
      `INSERT INTO purchase_items (
         id, business_id, purchase_id, product_id, product_name, sku, hsn_code,
         unit, quantity, unit_rate, discount_amount, gst_rate, tax_amount, line_total
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const totalLineTaxable = calc.lines.reduce((s, lc) => s + lc.taxableValue, 0);

    for (let i = 0; i < resolvedLines.length; i++) {
      const l = resolvedLines[i];
      const lc = calc.lines[i];
      insertItem.run(
        `pi_${crypto.randomUUID()}`,
        businessId,
        purchaseId,
        l.productId,
        l.name,
        l.sku,
        l.hsnCode,
        l.unit,
        l.quantity,
        l.unitRate,
        l.discountAmount,
        l.gstRate,
        lc.taxAmount,
        lc.lineTotal
      );

      if (!isDraft && l.productId) {
        const conv = convertToBaseUnit(db, {
          businessId,
          productId: l.productId,
          quantity: l.quantity,
          transactionUnit: l.unit,
        });

        const share =
          totalLineTaxable > 0
            ? lc.taxableValue / totalLineTaxable
            : 1 / Math.max(1, resolvedLines.length);
        const netBillAdj = (calc.shippingCharges - calc.billDiscountAmount) * share;
        const effectiveLineCost = Math.max(0, lc.taxableValue + netBillAdj);

        const curProd = db
          .prepare(
            "SELECT COALESCE(stock_qty, 0) as stock_qty, COALESCE(cost_price, 0) as cost_price FROM products WHERE id = ? AND business_id = ?"
          )
          .get(l.productId, businessId) as
          | { stock_qty: number; cost_price: number }
          | undefined;

        const existingQty = Math.max(0, curProd?.stock_qty ?? 0);
        const existingCost = Math.max(0, curProd?.cost_price ?? 0);
        const receivedBaseQty = Math.max(0, conv.baseQuantity);
        const combinedQty = existingQty + receivedBaseQty;

        const weightedAvgCost =
          combinedQty > 0
            ? Math.round(((existingQty * existingCost + effectiveLineCost) / combinedQty) * 10000) /
              10000
            : conv.factor > 0
              ? roundMoney(l.unitRate / conv.factor)
              : l.unitRate;

        db.prepare(
          "UPDATE products SET cost_price = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
        ).run(weightedAvgCost, l.productId, businessId);

        applyStockMovement(db, {
          businessId,
          productId: l.productId,
          movementType: "purchase_received",
          quantity: conv.baseQuantity,
          referenceId: purchaseId,
          referenceNo: billNo,
          userId,
          userName,
          reason: `Purchase ${billNo}`,
          idempotencyKey: `purchase:${purchaseId}:${l.productId}:${i}`,
        });
      }
    }

    if (!isDraft) {
      recordSupplierLedger(db, {
        businessId,
        supplierId: supplier.id,
        purchaseId,
        referenceNo: billNo,
        entryType: "purchase",
        debit: 0,
        credit: calc.totalAmount,
        notes: supInvNo ? `Supplier Inv: ${supInvNo}` : undefined,
      });

      if (amountPaid > 0) {
        const method = input.paymentMethod ?? "cash";
        const accountName =
          input.accountName?.trim() ||
          (method === "cash" ? "Cash Drawer" : "Primary Bank");
        db.prepare(
          `INSERT INTO purchase_payments (
             id, business_id, purchase_id, amount, payment_method, reference_no,
             account_name, status, recorded_by, recorded_by_name
           ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`
        ).run(
          `ppay_${crypto.randomUUID()}`,
          businessId,
          purchaseId,
          amountPaid,
          method,
          input.paymentReference?.trim() || null,
          accountName,
          userId,
          userName
        );

        recordSupplierLedger(db, {
          businessId,
          supplierId: supplier.id,
          purchaseId,
          referenceNo: billNo,
          entryType: "payment",
          debit: amountPaid,
          credit: 0,
          notes: `Paid via ${method}`,
        });
      }

      postPurchaseAccounting(db, {
        businessId,
        purchaseId,
        billNo,
        billDate,
        totalAmount: calc.totalAmount,
        taxAmount: calc.taxTotal,
        amountPaid,
        balanceDue,
        paymentMethod: input.paymentMethod ?? "cash",
        paymentAccountId: input.paymentAccountId,
        userId,
        userName,
      });
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'purchase', ?, ?, ?)`
    ).run(
      `act_${crypto.randomUUID()}`,
      businessId,
      isDraft ? "Draft Purchase Saved" : "New Purchase",
      `${billNo} • ${supplier.name}`,
      calc.totalAmount
    );

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      module: "purchase",
      actionType: isDraft ? "Draft Purchase Saved" : "Purchase Created",
      entityType: "purchase_invoice",
      entityId: purchaseId,
      transactionRef: billNo,
      description: `${isDraft ? "Saved draft" : "Created"} purchase ${billNo} from ${supplier.name} (₹${calc.totalAmount})`,
      afterState: { billNo, totalAmount: calc.totalAmount, paymentStatus },
      idempotencyKey: `aud:pur:${purchaseId}`,
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return {
    purchaseId,
    billNo,
    totalAmount: calc.totalAmount,
    paidAmount: amountPaid,
    balanceDue,
    paymentStatus,
    idempotentHit: false,
  };
}

export function deleteOrReversePurchase(
  businessId: string,
  userId: string,
  userName: string,
  purchaseId: string
): { mode: "deleted" | "reversed" } {
  const db = getDb();
  const pur = db
    .prepare(
      "SELECT id, bill_no, supplier_id, status, balance_due FROM purchase_invoices WHERE id = ? AND business_id = ?"
    )
    .get(purchaseId, businessId) as
    | {
        id: string;
        bill_no: string;
        supplier_id: string | null;
        status: string;
        balance_due: number;
      }
    | undefined;

  if (!pur) throw new Error("Purchase bill not found.");

  if (pur.status === "draft") {
    db.prepare("DELETE FROM purchase_invoices WHERE id = ? AND business_id = ?").run(
      purchaseId,
      businessId
    );
    return { mode: "deleted" };
  }

  if (pur.status === "cancelled") {
    return { mode: "reversed" };
  }

  db.exec("BEGIN");
  try {
    reverseTransactionMovements(
      db,
      businessId,
      purchaseId,
      userId,
      userName,
      `Purchase ${pur.bill_no} cancelled`
    );

    reverseLinkedVouchers(db, {
      businessId,
      sourceTypes: ["purchase_invoice"],
      sourceId: purchaseId,
      reason: `Purchase ${pur.bill_no} cancelled`,
      userId,
      userName,
    });

    if (pur.supplier_id && pur.balance_due > 0) {
      recordSupplierLedger(db, {
        businessId,
        supplierId: pur.supplier_id,
        purchaseId,
        referenceNo: pur.bill_no,
        entryType: "reversal",
        debit: pur.balance_due,
        credit: 0,
        notes: "Purchase cancelled / reversed",
      });
    }

    db.prepare(
      "UPDATE purchase_invoices SET status = 'cancelled', payment_status = 'cancelled', balance_due = 0, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
    ).run(purchaseId, businessId);

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name)
       VALUES (?, ?, 'purchase', 'Purchase Cancelled', ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, pur.bill_no);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { mode: "reversed" };
}

export function recordPurchasePayment(
  businessId: string,
  userId: string,
  userName: string,
  purchaseId: string,
  params: {
    amount: number;
    paymentMethod: PaymentMethod;
    referenceNo?: string;
    accountName?: string;
  }
) {
  const db = getDb();
  const pur = db
    .prepare(
      "SELECT id, bill_no, supplier_id, total_amount, paid_amount, balance_due, status FROM purchase_invoices WHERE id = ? AND business_id = ?"
    )
    .get(purchaseId, businessId) as
    | {
        id: string;
        bill_no: string;
        supplier_id: string | null;
        total_amount: number;
        paid_amount: number;
        balance_due: number;
        status: string;
      }
    | undefined;

  if (!pur) throw new Error("Purchase bill not found.");
  if (pur.status !== "confirmed") {
    throw new Error("Only confirmed purchase bills can accept payments.");
  }

  const amount = roundMoney(Number(params.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }
  if (amount > pur.balance_due + 0.01) {
    throw new Error(`Payment exceeds due amount (₹${pur.balance_due}).`);
  }

  const nextPaid = roundMoney(pur.paid_amount + amount);
  const nextDue = roundMoney(Math.max(0, pur.total_amount - nextPaid));
  const nextStatus = nextDue === 0 ? "paid" : "partially_paid";

  db.exec("BEGIN");
  try {
    const ppayId = `ppay_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO purchase_payments (
         id, business_id, purchase_id, amount, payment_method, reference_no,
         account_name, status, recorded_by, recorded_by_name
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`
    ).run(
      ppayId,
      businessId,
      purchaseId,
      amount,
      params.paymentMethod,
      params.referenceNo?.trim() || null,
      params.accountName?.trim() ||
        (params.paymentMethod === "cash" ? "Cash Drawer" : "Primary Bank"),
      userId,
      userName
    );

    postPaymentReceiptVoucher(db, {
      businessId,
      kind: "payment",
      sourceType: "purchase_payment",
      sourceId: ppayId,
      referenceNo: pur.bill_no,
      amount,
      paymentMethod: params.paymentMethod,
      userId,
      userName,
      narration: `Purchase payment on ${pur.bill_no}`,
    });

    db.prepare(
      "UPDATE purchase_invoices SET paid_amount = ?, balance_due = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
    ).run(nextPaid, nextDue, nextStatus, purchaseId, businessId);

    if (pur.supplier_id) {
      recordSupplierLedger(db, {
        businessId,
        supplierId: pur.supplier_id,
        purchaseId,
        referenceNo: pur.bill_no,
        entryType: "payment",
        debit: amount,
        credit: 0,
        notes: `Payment via ${params.paymentMethod}`,
      });
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'purchase', 'Supplier Payment', ?, ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, pur.bill_no, amount);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { paidAmount: nextPaid, balanceDue: nextDue, paymentStatus: nextStatus };
}

export function processPurchaseReturn(
  businessId: string,
  userId: string,
  userName: string,
  purchaseId: string,
  params: { itemId: string; quantity: number; reason?: string }
) {
  const db = getDb();
  const pur = db
    .prepare(
      "SELECT id, bill_no, supplier_id, status, return_amount, balance_due FROM purchase_invoices WHERE id = ? AND business_id = ?"
    )
    .get(purchaseId, businessId) as
    | {
        id: string;
        bill_no: string;
        supplier_id: string | null;
        status: string;
        return_amount: number;
        balance_due: number;
      }
    | undefined;

  if (!pur || pur.status !== "confirmed") {
    throw new Error("Confirmed purchase bill not found.");
  }

  const item = db
    .prepare(
      "SELECT id, product_id, product_name, quantity, unit_rate, gst_rate, returned_qty FROM purchase_items WHERE id = ? AND purchase_id = ? AND business_id = ?"
    )
    .get(params.itemId, purchaseId, businessId) as
    | {
        id: string;
        product_id: string | null;
        product_name: string;
        quantity: number;
        unit_rate: number;
        gst_rate: number;
        returned_qty: number;
      }
    | undefined;

  if (!item) throw new Error("Purchase item not found.");
  const returnQty = Number(params.quantity);
  const eligible = item.quantity - item.returned_qty;
  if (!Number.isFinite(returnQty) || returnQty <= 0 || returnQty > eligible) {
    throw new Error(`Invalid return quantity. Eligible: ${eligible}`);
  }

  const refundAmount = roundMoney(
    returnQty * item.unit_rate * (1 + item.gst_rate / 100)
  );

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO purchase_returns (
         id, business_id, purchase_id, product_id, product_name,
         quantity, refund_amount, reason, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `pret_${crypto.randomUUID()}`,
      businessId,
      purchaseId,
      item.product_id,
      item.product_name,
      returnQty,
      refundAmount,
      params.reason?.trim() || "Purchase return",
      userId
    );

    db.prepare(
      "UPDATE purchase_items SET returned_qty = returned_qty + ? WHERE id = ? AND business_id = ?"
    ).run(returnQty, item.id, businessId);

    const nextDue = roundMoney(Math.max(0, pur.balance_due - refundAmount));
    db.prepare(
      "UPDATE purchase_invoices SET return_amount = return_amount + ?, balance_due = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
    ).run(refundAmount, nextDue, purchaseId, businessId);

    if (item.product_id) {
      applyStockMovement(db, {
        businessId,
        productId: item.product_id,
        movementType: "purchase_return",
        quantity: Math.round(returnQty),
        referenceId: purchaseId,
        referenceNo: pur.bill_no,
        userId,
        userName,
        reason: params.reason?.trim() || `Return on ${pur.bill_no}`,
      });
    }

    if (pur.supplier_id) {
      recordSupplierLedger(db, {
        businessId,
        supplierId: pur.supplier_id,
        purchaseId,
        referenceNo: pur.bill_no,
        entryType: "return",
        debit: refundAmount,
        credit: 0,
        notes: `Returned ${returnQty} x ${item.product_name}`,
      });
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'purchase', 'Purchase Return', ?, ?)`
    ).run(
      `act_${crypto.randomUUID()}`,
      businessId,
      `${pur.bill_no} • ${item.product_name}`,
      refundAmount
    );

    postReturnAccounting(db, {
      businessId,
      kind: "purchase_return",
      returnId: `pret_acc_${purchaseId}_${item.id}_${Date.now()}`,
      returnNo: pur.bill_no,
      returnDate: new Date().toISOString().slice(0, 10),
      totalReturn: refundAmount,
      taxReturn: roundMoney(refundAmount - refundAmount / (1 + (item.gst_rate || 0) / 100)),
      userId,
      userName,
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { refundAmount, returnQty };
}

export function getPurchaseDetails(businessId: string, purchaseId: string) {
  const db = getDb();
  const purchase = db
    .prepare("SELECT * FROM purchase_invoices WHERE id = ? AND business_id = ?")
    .get(purchaseId, businessId) as Record<string, unknown> | undefined;

  if (!purchase) return null;

  const business = db
    .prepare("SELECT name, gstin, address, phone, email, currency FROM businesses WHERE id = ?")
    .get(businessId) as Record<string, unknown> | undefined;

  const items = db
    .prepare("SELECT * FROM purchase_items WHERE purchase_id = ? AND business_id = ?")
    .all(purchaseId, businessId) as Array<Record<string, unknown>>;

  const payments = db
    .prepare(
      "SELECT * FROM purchase_payments WHERE purchase_id = ? AND business_id = ? ORDER BY created_at DESC"
    )
    .all(purchaseId, businessId) as Array<Record<string, unknown>>;

  const returns = db
    .prepare(
      "SELECT * FROM purchase_returns WHERE purchase_id = ? AND business_id = ? ORDER BY created_at DESC"
    )
    .all(purchaseId, businessId) as Array<Record<string, unknown>>;

  return {
    purchase: { ...purchase },
    business: business ? { ...business } : null,
    items: items.map((i) => ({ ...i })),
    payments: payments.map((p) => ({ ...p })),
    returns: returns.map((r) => ({ ...r })),
  };
}
