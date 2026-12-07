import crypto from "node:crypto";
import {
  postPaymentReceiptVoucher,
  postReturnAccounting,
  postSaleAccounting,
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

export type PaymentMethod = "cash" | "upi" | "card" | "bank_transfer" | (string & {});

export interface SalesSummary {
  totalSales: number;
  salesChangePct: number | null;
  totalBills: number;
  billsChangePct: number | null;
  totalCustomers: number;
  customersChangePct: number | null;
  avgBillValue: number;
  avgChangePct: number | null;
}

function querySalesStats(businessId: string, start: string, end: string) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
         COALESCE(SUM(total_amount - return_amount), 0) as net_sales,
         COUNT(*) as bill_count,
         COUNT(DISTINCT COALESCE(customer_id, customer_name)) as customer_count
       FROM sales_invoices
       WHERE business_id = ?
         AND status = 'confirmed'
         AND invoice_date BETWEEN ? AND ?`
    )
    .get(businessId, start, end) as {
    net_sales: number;
    bill_count: number;
    customer_count: number;
  };

  const avg = row.bill_count > 0 ? roundMoney(row.net_sales / row.bill_count) : 0;
  return {
    netSales: roundMoney(row.net_sales),
    billCount: row.bill_count,
    customerCount: row.customer_count,
    avgBillValue: avg,
  };
}

export function getSalesSummary(
  businessId: string,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): SalesSummary {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const cur = querySalesStats(businessId, bounds.start, bounds.end);
  const prev = querySalesStats(businessId, bounds.prevStart, bounds.prevEnd);

  return {
    totalSales: cur.netSales,
    salesChangePct: calcPctChange(cur.netSales, prev.netSales),
    totalBills: cur.billCount,
    billsChangePct: calcPctChange(cur.billCount, prev.billCount),
    totalCustomers: cur.customerCount,
    customersChangePct: calcPctChange(cur.customerCount, prev.customerCount),
    avgBillValue: cur.avgBillValue,
    avgChangePct: calcPctChange(cur.avgBillValue, prev.avgBillValue),
  };
}

export interface SaleProductOption {
  id: string;
  name: string;
  description: string | null;
  category: string;
  sku: string;
  barcode: string | null;
  hsn_code: string | null;
  unit: string;
  sale_price: number;
  gst_rate: number;
  tax_inclusive: number;
  stock_qty: number;
  image_url: string | null;
}

export function searchSaleProducts(
  businessId: string,
  q = "",
  category = "all"
): {
  products: SaleProductOption[];
  categories: Array<{ name: string; count: number }>;
} {
  const db = getDb();
  const where: string[] = [
    "business_id = ?",
    "is_active = 1",
    "COALESCE(status, 'active') = 'active'",
  ];
  const params: Array<string | number> = [businessId];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push(
      "(name LIKE ? OR sku LIKE ? OR COALESCE(barcode, '') LIKE ? OR COALESCE(brand, '') LIKE ? OR category LIKE ?)"
    );
    params.push(like, like, like, like, like);
  }
  if (category && category !== "all") {
    where.push("COALESCE(category, 'General') = ?");
    params.push(category);
  }

  const products = db
    .prepare(
      `SELECT id, name, description, COALESCE(category, 'General') as category,
              sku, barcode, hsn_code, unit, sale_price, gst_rate,
              COALESCE(tax_inclusive, 0) as tax_inclusive, stock_qty, image_url
       FROM products
       WHERE ${where.join(" AND ")}
       ORDER BY name ASC
       LIMIT 60`
    )
    .all(...params) as SaleProductOption[];

  const catRows = db
    .prepare(
      `SELECT COALESCE(category, 'General') as name, COUNT(*) as count
       FROM products
       WHERE business_id = ? AND is_active = 1 AND COALESCE(status, 'active') = 'active'
       GROUP BY COALESCE(category, 'General')
       ORDER BY count DESC, name ASC`
    )
    .all(businessId) as Array<{ name: string; count: number }>;

  return {
    products: products.map((p) => ({ ...p })),
    categories: catRows.map((c) => ({ ...c })),
  };
}

export interface CreateSaleItemInput {
  productId?: string | null;
  name: string;
  description?: string;
  sku?: string;
  hsnCode?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  gstRate?: number;
  taxInclusive?: boolean;
  isCustom?: boolean;
}

export interface CreateSaleInput {
  items: CreateSaleItemInput[];
  customerId?: string | null;
  customerName?: string;
  customerPhone?: string;
  customerGstin?: string;
  customerAddress?: string;
  discountType?: "fixed" | "percent";
  discountValue?: number;
  shippingCharges?: number;
  isInterstate?: boolean;
  paymentMethod?: PaymentMethod;
  paymentAccountId?: string | null;
  amountReceived?: number;
  paymentReference?: string;
  invoiceDate?: string;
  dueDate?: string;
  idempotencyKey?: string;
  status?: "confirmed" | "draft";
}

export function createSalesInvoice(
  businessId: string,
  userId: string,
  userName: string,
  input: CreateSaleInput,
  permissions: { canDiscount: boolean; canPriceOverride: boolean }
) {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Add at least one item to the bill.");
  }

  const db = getDb();

  if (input.idempotencyKey) {
    const existing = db
      .prepare(
        "SELECT id, invoice_no, total_amount FROM sales_invoices WHERE business_id = ? AND idempotency_key = ? LIMIT 1"
      )
      .get(businessId, input.idempotencyKey) as
      | { id: string; invoice_no: string; total_amount: number }
      | undefined;
    if (existing) {
      return {
        invoiceId: existing.id,
        invoiceNo: existing.invoice_no,
        totalAmount: existing.total_amount,
        idempotentHit: true,
      };
    }
  }

  const biz = db
    .prepare(
      `SELECT name, COALESCE(invoice_prefix, 'INV') as invoice_prefix,
              COALESCE(next_invoice_seq, 1008) as next_invoice_seq,
              COALESCE(allow_negative_stock, 0) as allow_negative_stock,
              COALESCE(round_off_enabled, 1) as round_off_enabled,
              COALESCE(gst_enabled, 1) as gst_enabled
       FROM businesses WHERE id = ?`
    )
    .get(businessId) as
    | {
        name: string;
        invoice_prefix: string;
        next_invoice_seq: number;
        allow_negative_stock: number;
        round_off_enabled: number;
        gst_enabled: number;
      }
    | undefined;

  if (!biz) throw new Error("Business not found.");

  if ((input.discountValue ?? 0) > 0 && !permissions.canDiscount) {
    throw new Error("You do not have permission to apply bill discounts.");
  }

  // Validate items against DB products
  const resolvedLines: Array<{
    productId: string | null;
    name: string;
    description: string | null;
    sku: string | null;
    hsnCode: string | null;
    unit: string;
    baseQuantity?: number;
    quantity: number;
    unitPrice: number;
    costPrice: number;
    discountAmount: number;
    gstRate: number;
    taxInclusive: boolean;
    isCustom: boolean;
  }> = [];

  for (const item of input.items) {
    const qty = Number(item.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Invalid quantity for "${item.name}".`);
    }

    if (item.productId && !item.isCustom) {
      const prod = db
        .prepare(
          `SELECT id, name, description, sku, hsn_code, unit, sale_price, cost_price,
                  gst_rate, COALESCE(tax_inclusive, 0) as tax_inclusive, stock_qty,
                  is_active, COALESCE(status, 'active') as status
           FROM products WHERE id = ? AND business_id = ?`
        )
        .get(item.productId, businessId) as
        | {
            id: string;
            name: string;
            description: string | null;
            sku: string;
            hsn_code: string | null;
            unit: string;
            sale_price: number;
            cost_price: number;
            gst_rate: number;
            tax_inclusive: number;
            stock_qty: number;
            is_active: number;
            status: string;
          }
        | undefined;

      if (!prod || prod.is_active !== 1 || prod.status !== "active") {
        throw new Error(`Product "${item.name}" is inactive or unavailable.`);
      }

      const txUnit = item.unit?.trim() || prod.unit;
      const conv = convertToBaseUnit(db, {
        businessId,
        productId: prod.id,
        quantity: qty,
        transactionUnit: txUnit,
      });

      if (input.status !== "draft" && prod.stock_qty < conv.baseQuantity && !biz.allow_negative_stock) {
        throw new Error(
          `Insufficient stock for "${prod.name}". Available: ${prod.stock_qty} ${conv.baseUnit}.`
        );
      }

      const finalUnitPrice =
        item.unitPrice !== prod.sale_price && permissions.canPriceOverride
          ? Math.max(0, Number(item.unitPrice))
          : prod.sale_price;

      resolvedLines.push({
        productId: prod.id,
        name: prod.name,
        description: prod.description,
        sku: prod.sku,
        hsnCode: prod.hsn_code,
        unit: txUnit,
        baseQuantity: conv.baseQuantity,
        quantity: qty,
        unitPrice: finalUnitPrice,
        costPrice: prod.cost_price * conv.factor,
        discountAmount: Math.max(0, Number(item.discountAmount ?? 0)),
        gstRate: biz.gst_enabled ? prod.gst_rate : 0,
        taxInclusive: Boolean(prod.tax_inclusive),
        isCustom: false,
      });
    } else {
      const price = Number(item.unitPrice);
      if (!item.name.trim() || !Number.isFinite(price) || price < 0) {
        throw new Error("Custom items require a valid name and price.");
      }
      resolvedLines.push({
        productId: null,
        name: item.name.trim(),
        description: item.description?.trim() || null,
        sku: item.sku?.trim() || "CUSTOM",
        hsnCode: item.hsnCode?.trim() || null,
        unit: item.unit?.trim() || "pcs",
        quantity: qty,
        unitPrice: price,
        costPrice: 0,
        discountAmount: Math.max(0, Number(item.discountAmount ?? 0)),
        gstRate: biz.gst_enabled ? Math.max(0, Number(item.gstRate ?? 0)) : 0,
        taxInclusive: Boolean(item.taxInclusive),
        isCustom: true,
      });
    }
  }

  const calc = calculateInvoiceTotals({
    items: resolvedLines.map((l) => ({
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      discountAmount: l.discountAmount,
      gstRate: l.gstRate,
      taxInclusive: l.taxInclusive,
    })),
    discountType: input.discountType ?? "fixed",
    discountValue: input.discountValue ?? 0,
    shippingCharges: input.shippingCharges ?? 0,
    isInterstate: Boolean(input.isInterstate),
    roundOffEnabled: Boolean(biz.round_off_enabled),
  });

  // Customer snapshot
  let customerId: string | null = null;
  let customerName = input.customerName?.trim() || "Walk-in Customer";
  let customerPhone = input.customerPhone?.trim() || null;
  let customerGstin = input.customerGstin?.trim() || null;
  const customerAddress = input.customerAddress?.trim() || null;

  if (input.customerId) {
    const cust = db
      .prepare("SELECT id, name, phone, gstin FROM customers WHERE id = ? AND business_id = ?")
      .get(input.customerId, businessId) as
      | { id: string; name: string; phone: string | null; gstin: string | null }
      | undefined;
    if (cust) {
      customerId = cust.id;
      customerName = cust.name;
      customerPhone = customerPhone ?? cust.phone;
      customerGstin = customerGstin ?? cust.gstin;
    }
  }

  const isDraft = input.status === "draft";
  const amountReceived = isDraft
    ? 0
    : Math.max(0, roundMoney(Number(input.amountReceived ?? calc.totalAmount)));
  const appliedPayment = Math.min(calc.totalAmount, amountReceived);
  const balanceDue = roundMoney(Math.max(0, calc.totalAmount - appliedPayment));
  const paymentStatus = isDraft
    ? "unpaid"
    : balanceDue === 0
      ? "paid"
      : appliedPayment > 0
        ? "partially_paid"
        : "unpaid";

  const invoiceId = `inv_${crypto.randomUUID()}`;
  const invoiceDate = input.invoiceDate?.trim() || new Date().toISOString().slice(0, 10);

  // Check customer credit limit & compute dueDate if customer is linked or explicit dueDate provided
  let dueDate: string | null = input.dueDate?.trim() || null;
  let custBalanceBefore = 0;
  let custCreditLimit = 0;
  if (customerId && !isDraft) {
    const custFin = db
      .prepare(
        "SELECT COALESCE(balance, 0) as balance, COALESCE(credit_limit, 0) as credit_limit, COALESCE(credit_period_days, 30) as credit_period_days FROM customers WHERE id = ? AND business_id = ?"
      )
      .get(customerId, businessId) as
      | { balance: number; credit_limit: number; credit_period_days: number }
      | undefined;
    if (custFin) {
      custBalanceBefore = custFin.balance;
      custCreditLimit = custFin.credit_limit;
      if (!dueDate) {
        const d = new Date(invoiceDate);
        d.setDate(d.getDate() + (custFin.credit_period_days || 30));
        dueDate = d.toISOString().slice(0, 10);
      }

      const bizBlock = db
        .prepare("SELECT COALESCE(block_on_credit_limit, 0) as blk FROM businesses WHERE id = ?")
        .get(businessId) as { blk: number } | undefined;
      if (
        bizBlock?.blk === 1 &&
        custCreditLimit > 0 &&
        custBalanceBefore + balanceDue > custCreditLimit
      ) {
        throw new Error(
          `Credit limit exceeded (Limit: ₹${custCreditLimit}, Projected: ₹${roundMoney(custBalanceBefore + balanceDue)}).`
        );
      }
    }
  }

  let invoiceNo = "";

  db.exec("BEGIN");
  try {
    // Atomic sequence increment for collision-free invoice number
    const seqRow = db
      .prepare(
        "SELECT COALESCE(next_invoice_seq, 1008) as seq FROM businesses WHERE id = ?"
      )
      .get(businessId) as { seq: number };
    invoiceNo = `${biz.invoice_prefix}-${seqRow.seq}`;
    db.prepare(
      "UPDATE businesses SET next_invoice_seq = ? WHERE id = ?"
    ).run(seqRow.seq + 1, businessId);

    db.prepare(
      `INSERT INTO sales_invoices (
         id, business_id, invoice_no, customer_id, customer_name, customer_phone,
         customer_gstin, customer_address, status, subtotal, discount_type,
         discount_value, discount_amount, shipping_charges, tax_amount,
         cgst_amount, sgst_amount, igst_amount, round_off, return_amount,
         total_amount, paid_amount, balance_due, payment_status, is_interstate,
         invoice_date, due_date, idempotency_key, created_by, created_by_name
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      invoiceId,
      businessId,
      invoiceNo,
      customerId,
      customerName,
      customerPhone,
      customerGstin,
      customerAddress,
      isDraft ? "draft" : "confirmed",
      calc.subtotal,
      input.discountType ?? "fixed",
      input.discountValue ?? 0,
      roundMoney(calc.itemDiscountTotal + calc.billDiscountAmount),
      calc.shippingCharges,
      calc.taxTotal,
      calc.cgstAmount,
      calc.sgstAmount,
      calc.igstAmount,
      calc.roundOff,
      calc.totalAmount,
      appliedPayment,
      balanceDue,
      paymentStatus,
      input.isInterstate ? 1 : 0,
      invoiceDate,
      dueDate,
      input.idempotencyKey ?? null,
      userId,
      userName
    );

    const insertItem = db.prepare(
      `INSERT INTO sales_items (
         id, business_id, invoice_id, product_id, product_name, description,
         sku, hsn_code, unit, quantity, unit_price, cost_price,
         gst_rate, tax_inclusive, tax_amount, discount_amount, line_total, is_custom
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (let i = 0; i < resolvedLines.length; i++) {
      const line = resolvedLines[i];
      const lineCalc = calc.lines[i];
      insertItem.run(
        `si_${crypto.randomUUID()}`,
        businessId,
        invoiceId,
        line.productId,
        line.name,
        line.description,
        line.sku,
        line.hsnCode,
        line.unit,
        line.quantity,
        line.unitPrice,
        line.costPrice,
        line.gstRate,
        line.taxInclusive ? 1 : 0,
        lineCalc.taxAmount,
        line.discountAmount,
        lineCalc.lineTotal,
        line.isCustom ? 1 : 0
      );

      if (!isDraft && line.productId) {
        applyStockMovement(db, {
          businessId,
          productId: line.productId,
          movementType: "sale",
          quantity: line.baseQuantity ?? line.quantity,
          referenceId: invoiceId,
          referenceNo: invoiceNo,
          userId,
          userName,
          reason: `Sale invoice ${invoiceNo}`,
          idempotencyKey: `sale:${invoiceId}:${line.productId}:${i}`,
        });
      }
    }

    if (!isDraft && appliedPayment > 0) {
      const method = input.paymentMethod ?? "cash";
      db.prepare(
        `INSERT INTO invoice_payments (
           id, business_id, invoice_id, amount, payment_method, reference_no,
           account_name, status, recorded_by, recorded_by_name
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`
      ).run(
        `pay_${crypto.randomUUID()}`,
        businessId,
        invoiceId,
        appliedPayment,
        method,
        input.paymentReference?.trim() || null,
        method === "cash" ? "Cash Drawer" : "Primary Bank",
        userId,
        userName
      );
    }

    if (!isDraft) {
      const totalCogs = roundMoney(
        resolvedLines.reduce((sum, l) => sum + l.quantity * l.costPrice, 0)
      );
      postSaleAccounting(db, {
        businessId,
        invoiceId,
        invoiceNo,
        invoiceDate,
        totalAmount: calc.totalAmount,
        taxAmount: calc.taxTotal,
        paidAmount: appliedPayment,
        balanceDue,
        totalCogs,
        paymentMethod: input.paymentMethod ?? "cash",
        paymentAccountId: input.paymentAccountId,
        userId,
        userName,
      });
    }

    if (!isDraft && customerId) {
      let running = roundMoney(custBalanceBefore + calc.totalAmount);
      db.prepare(
        `INSERT INTO customer_ledger (
           id, business_id, customer_id, invoice_id, reference_no,
           entry_type, debit, credit, balance_after, notes
         ) VALUES (?, ?, ?, ?, ?, 'sale', ?, 0, ?, ?)`
      ).run(
        `cl_${crypto.randomUUID()}`,
        businessId,
        customerId,
        invoiceId,
        invoiceNo,
        calc.totalAmount,
        running,
        `Sales Invoice ${invoiceNo}`
      );

      if (appliedPayment > 0) {
        running = roundMoney(running - appliedPayment);
        db.prepare(
          `INSERT INTO customer_ledger (
             id, business_id, customer_id, invoice_id, reference_no,
             entry_type, debit, credit, balance_after, notes
           ) VALUES (?, ?, ?, ?, ?, 'payment', 0, ?, ?, ?)`
        ).run(
          `cl_${crypto.randomUUID()}`,
          businessId,
          customerId,
          invoiceId,
          invoiceNo,
          appliedPayment,
          running,
          `Payment on ${invoiceNo}`
        );
      }

      db.prepare(
        "UPDATE customers SET balance = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
      ).run(running, customerId, businessId);
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'sale', ?, ?, ?)`
    ).run(
      `act_${crypto.randomUUID()}`,
      businessId,
      isDraft ? "Draft Bill Saved" : "New Sale",
      `${invoiceNo} • ${customerName}`,
      calc.totalAmount
    );

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      module: "sales",
      actionType: isDraft ? "Draft Invoice Saved" : "Sales Invoice Created",
      entityType: "sales_invoice",
      entityId: invoiceId,
      transactionRef: invoiceNo,
      description: `${isDraft ? "Saved draft" : "Created"} invoice ${invoiceNo} for ${customerName} (₹${calc.totalAmount})`,
      afterState: { invoiceNo, totalAmount: calc.totalAmount, paymentStatus },
      idempotencyKey: `aud:sale:${invoiceId}`,
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return {
    invoiceId,
    invoiceNo,
    totalAmount: calc.totalAmount,
    paidAmount: appliedPayment,
    balanceDue,
    paymentStatus,
    idempotentHit: false,
  };
}

export function recordInvoicePayment(
  businessId: string,
  userId: string,
  userName: string,
  invoiceId: string,
  params: { amount: number; paymentMethod: PaymentMethod; referenceNo?: string }
) {
  const db = getDb();
  const inv = db
    .prepare(
      "SELECT id, invoice_no, total_amount, paid_amount, balance_due, status FROM sales_invoices WHERE id = ? AND business_id = ?"
    )
    .get(invoiceId, businessId) as
    | {
        id: string;
        invoice_no: string;
        total_amount: number;
        paid_amount: number;
        balance_due: number;
        status: string;
      }
    | undefined;

  if (!inv) throw new Error("Invoice not found.");
  if (inv.status === "cancelled") {
    throw new Error("Cannot record payment on a cancelled invoice.");
  }

  const amount = roundMoney(Number(params.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }
  if (amount > inv.balance_due + 0.01) {
    throw new Error(
      `Payment (₹${amount}) exceeds balance due (₹${inv.balance_due}).`
    );
  }

  const nextPaid = roundMoney(inv.paid_amount + amount);
  const nextBalance = roundMoney(Math.max(0, inv.total_amount - nextPaid));
  const nextStatus = nextBalance === 0 ? "paid" : "partially_paid";

  db.exec("BEGIN");
  try {
    const invPayId = `pay_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO invoice_payments (
         id, business_id, invoice_id, amount, payment_method, reference_no,
         account_name, status, recorded_by, recorded_by_name
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`
    ).run(
      invPayId,
      businessId,
      invoiceId,
      amount,
      params.paymentMethod,
      params.referenceNo?.trim() || null,
      params.paymentMethod === "cash" ? "Cash Drawer" : "Primary Bank",
      userId,
      userName
    );

    postPaymentReceiptVoucher(db, {
      businessId,
      kind: "receipt",
      sourceType: "invoice_payment",
      sourceId: invPayId,
      referenceNo: inv.invoice_no,
      amount,
      paymentMethod: params.paymentMethod,
      userId,
      userName,
      narration: `Invoice payment on ${inv.invoice_no}`,
    });

    db.prepare(
      "UPDATE sales_invoices SET paid_amount = ?, balance_due = ?, payment_status = ? WHERE id = ? AND business_id = ?"
    ).run(nextPaid, nextBalance, nextStatus, invoiceId, businessId);

    const invCust = db
      .prepare("SELECT customer_id FROM sales_invoices WHERE id = ?")
      .get(invoiceId) as { customer_id: string | null } | undefined;
    if (invCust?.customer_id) {
      const cRow = db
        .prepare("SELECT balance FROM customers WHERE id = ? AND business_id = ?")
        .get(invCust.customer_id, businessId) as { balance: number } | undefined;
      if (cRow) {
        const nextCustBal = roundMoney(cRow.balance - amount);
        db.prepare(
          "UPDATE customers SET balance = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
        ).run(nextCustBal, invCust.customer_id, businessId);
        db.prepare(
          `INSERT INTO customer_ledger (
             id, business_id, customer_id, invoice_id, reference_no,
             entry_type, debit, credit, balance_after, notes
           ) VALUES (?, ?, ?, ?, ?, 'payment', 0, ?, ?, ?)`
        ).run(
          `cl_${crypto.randomUUID()}`,
          businessId,
          invCust.customer_id,
          invoiceId,
          inv.invoice_no,
          amount,
          nextCustBal,
          `Payment via ${params.paymentMethod}`
        );
      }
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'sale', 'Payment Received', ?, ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, inv.invoice_no, amount);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { paidAmount: nextPaid, balanceDue: nextBalance, paymentStatus: nextStatus };
}

export function cancelSalesInvoice(
  businessId: string,
  userId: string,
  userName: string,
  invoiceId: string,
  reason = "Invoice cancelled"
) {
  const db = getDb();
  const inv = db
    .prepare(
      "SELECT id, invoice_no, customer_id, balance_due, status FROM sales_invoices WHERE id = ? AND business_id = ?"
    )
    .get(invoiceId, businessId) as
    | {
        id: string;
        invoice_no: string;
        customer_id: string | null;
        balance_due: number;
        status: string;
      }
    | undefined;

  if (!inv) throw new Error("Invoice not found.");
  if (inv.status === "cancelled") {
    return { alreadyCancelled: true };
  }

  db.exec("BEGIN");
  try {
    reverseTransactionMovements(db, businessId, invoiceId, userId, userName, reason);

    reverseLinkedVouchers(db, {
      businessId,
      sourceTypes: ["sales_invoice", "sales_invoice_cogs"],
      sourceId: invoiceId,
      reason,
      userId,
      userName,
    });

    if (inv.customer_id && inv.balance_due > 0) {
      const cRow = db
        .prepare("SELECT balance FROM customers WHERE id = ? AND business_id = ?")
        .get(inv.customer_id, businessId) as { balance: number } | undefined;
      if (cRow) {
        const nextBal = roundMoney(cRow.balance - inv.balance_due);
        db.prepare(
          "UPDATE customers SET balance = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
        ).run(nextBal, inv.customer_id, businessId);
        db.prepare(
          `INSERT INTO customer_ledger (
             id, business_id, customer_id, invoice_id, reference_no,
             entry_type, debit, credit, balance_after, notes
           ) VALUES (?, ?, ?, ?, ?, 'reversal', 0, ?, ?, ?)`
        ).run(
          `cl_${crypto.randomUUID()}`,
          businessId,
          inv.customer_id,
          invoiceId,
          inv.invoice_no,
          inv.balance_due,
          nextBal,
          `Cancelled ${inv.invoice_no} (${reason})`
        );
      }
    }

    db.prepare(
      "UPDATE sales_invoices SET status = 'cancelled', payment_status = 'cancelled', balance_due = 0 WHERE id = ? AND business_id = ?"
    ).run(invoiceId, businessId);

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name)
       VALUES (?, ?, 'sale', 'Invoice Cancelled', ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, `${inv.invoice_no} (${reason})`);

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      module: "sales",
      actionType: "Sales Invoice Cancelled",
      entityType: "sales_invoice",
      entityId: invoiceId,
      transactionRef: inv.invoice_no,
      description: `Cancelled invoice ${inv.invoice_no}: ${reason}`,
      beforeState: { status: inv.status, balance_due: inv.balance_due },
      afterState: { status: "cancelled", balance_due: 0 },
      idempotencyKey: `aud:cancel_sale:${invoiceId}`,
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { alreadyCancelled: false };
}

export function processSalesReturn(
  businessId: string,
  userId: string,
  userName: string,
  invoiceId: string,
  params: {
    itemId: string;
    quantity: number;
    condition?: "sellable" | "damaged";
    reason?: string;
  }
) {
  const db = getDb();
  const inv = db
    .prepare(
      "SELECT id, invoice_no, customer_id, status, balance_due FROM sales_invoices WHERE id = ? AND business_id = ?"
    )
    .get(invoiceId, businessId) as
    | {
        id: string;
        invoice_no: string;
        customer_id: string | null;
        status: string;
        balance_due: number;
      }
    | undefined;

  if (!inv || inv.status !== "confirmed") {
    throw new Error("Confirmed sales invoice not found.");
  }

  const item = db
    .prepare(
      `SELECT id, product_id, product_name, quantity, unit_price,
              COALESCE(cost_price, 0) as cost_price, gst_rate,
              COALESCE(tax_amount, 0) as tax_amount,
              COALESCE(line_total, 0) as line_total,
              COALESCE(returned_qty, 0) as returned_qty
       FROM sales_items WHERE id = ? AND invoice_id = ? AND business_id = ?`
    )
    .get(params.itemId, invoiceId, businessId) as
    | {
        id: string;
        product_id: string | null;
        product_name: string;
        quantity: number;
        unit_price: number;
        cost_price: number;
        gst_rate: number;
        tax_amount: number;
        line_total: number;
        returned_qty: number;
      }
    | undefined;

  if (!item) throw new Error("Invoice item not found.");
  const returnQty = Number(params.quantity);
  const eligible = item.quantity - item.returned_qty;
  if (!Number.isFinite(returnQty) || returnQty <= 0 || returnQty > eligible) {
    throw new Error(`Invalid return quantity. Eligible: ${eligible}`);
  }

  const ratio = item.quantity > 0 ? returnQty / item.quantity : 0;
  const refundAmount =
    item.line_total > 0
      ? roundMoney(item.line_total * ratio)
      : roundMoney(returnQty * item.unit_price * (1 + item.gst_rate / 100));
  const taxReturn =
    item.tax_amount > 0
      ? roundMoney(item.tax_amount * ratio)
      : roundMoney(refundAmount - refundAmount / (1 + (item.gst_rate || 0) / 100));
  const condition = params.condition === "damaged" ? "damaged" : "sellable";
  const cogsReturn =
    condition === "sellable"
      ? roundMoney(returnQty * Math.max(0, item.cost_price || 0))
      : 0;

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO sales_returns (
         id, business_id, invoice_id, product_id, product_name,
         quantity, condition, refund_amount, reason, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `sret_${crypto.randomUUID()}`,
      businessId,
      invoiceId,
      item.product_id,
      item.product_name,
      returnQty,
      condition,
      refundAmount,
      params.reason?.trim() || "Sales return",
      userId
    );

    db.prepare(
      "UPDATE sales_items SET returned_qty = COALESCE(returned_qty, 0) + ? WHERE id = ? AND business_id = ?"
    ).run(returnQty, item.id, businessId);

    const nextDue = roundMoney(Math.max(0, inv.balance_due - refundAmount));
    db.prepare(
      "UPDATE sales_invoices SET return_amount = return_amount + ?, balance_due = ? WHERE id = ? AND business_id = ?"
    ).run(refundAmount, nextDue, invoiceId, businessId);

    if (item.product_id && condition === "sellable") {
      applyStockMovement(db, {
        businessId,
        productId: item.product_id,
        movementType: "sales_return",
        quantity: Math.round(returnQty),
        referenceId: invoiceId,
        referenceNo: inv.invoice_no,
        userId,
        userName,
        reason: params.reason?.trim() || `Return on ${inv.invoice_no}`,
      });
    }

    if (inv.customer_id) {
      const cRow = db
        .prepare("SELECT balance FROM customers WHERE id = ? AND business_id = ?")
        .get(inv.customer_id, businessId) as { balance: number } | undefined;
      if (cRow) {
        const nextBal = roundMoney(cRow.balance - refundAmount);
        db.prepare(
          "UPDATE customers SET balance = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
        ).run(nextBal, inv.customer_id, businessId);
        db.prepare(
          `INSERT INTO customer_ledger (
             id, business_id, customer_id, invoice_id, reference_no,
             entry_type, debit, credit, balance_after, notes
           ) VALUES (?, ?, ?, ?, ?, 'return', 0, ?, ?, ?)`
        ).run(
          `cl_${crypto.randomUUID()}`,
          businessId,
          inv.customer_id,
          invoiceId,
          inv.invoice_no,
          refundAmount,
          nextBal,
          `Credit Note: ${returnQty} x ${item.product_name}`
        );
      }
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'sale', 'Sales Return', ?, ?)`
    ).run(
      `act_${crypto.randomUUID()}`,
      businessId,
      `${inv.invoice_no} • ${item.product_name}`,
      refundAmount
    );

    postReturnAccounting(db, {
      businessId,
      kind: "sales_return",
      returnId: `sret_acc_${invoiceId}_${item.id}_${Date.now()}`,
      returnNo: inv.invoice_no,
      returnDate: new Date().toISOString().slice(0, 10),
      totalReturn: refundAmount,
      taxReturn,
      cogsReturn,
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

export function getInvoiceDetails(businessId: string, invoiceId: string) {
  const db = getDb();
  const invoice = db
    .prepare("SELECT * FROM sales_invoices WHERE id = ? AND business_id = ?")
    .get(invoiceId, businessId) as Record<string, unknown> | undefined;

  if (!invoice) return null;

  const business = db
    .prepare("SELECT name, gstin, address, phone, email, currency, logo_url, signature_url FROM businesses WHERE id = ?")
    .get(businessId) as Record<string, unknown> | undefined;

  const items = db
    .prepare("SELECT * FROM sales_items WHERE invoice_id = ? AND business_id = ?")
    .all(invoiceId, businessId) as Array<Record<string, unknown>>;

  const payments = db
    .prepare(
      "SELECT * FROM invoice_payments WHERE invoice_id = ? AND business_id = ? ORDER BY created_at DESC"
    )
    .all(invoiceId, businessId) as Array<Record<string, unknown>>;

  return {
    invoice: { ...invoice },
    business: business ? { ...business } : null,
    items: items.map((i) => ({ ...i })),
    payments: payments.map((p) => ({ ...p })),
  };
}

export function getSalesTransactions(
  businessId: string,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
) {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, invoice_no, customer_name, customer_phone, status,
              total_amount, paid_amount, balance_due, payment_status, invoice_date, created_at
       FROM sales_invoices
       WHERE business_id = ? AND invoice_date BETWEEN ? AND ?
       ORDER BY invoice_date DESC, created_at DESC
       LIMIT 50`
    )
    .all(businessId, bounds.start, bounds.end) as Array<Record<string, unknown>>;

  return rows.map((r) => ({ ...r }));
}
