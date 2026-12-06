import crypto from "node:crypto";
import { getDb } from "./db";
import { reverseVoucher } from "./accounting-engine";
import { reverseLinkedVouchers } from "./accounting-integration";
import { recordAuditEvent } from "./audit-service";
import { reverseTransactionMovements } from "./inventory-service";
import { deleteOrReversePurchase } from "./purchase-service";
import { roundMoney } from "./sales-calc";
import { cancelSalesInvoice } from "./sales-service";

export type UnifiedTransactionCategory =
  | "sale"
  | "purchase"
  | "customer_payment"
  | "supplier_payment"
  | "sales_return"
  | "purchase_return"
  | "voucher"
  | "expense";

export interface UnifiedTransactionItem {
  id: string;
  category: UnifiedTransactionCategory;
  type: string;
  referenceNo: string;
  partyOrTitle: string;
  date: string;
  amount: number;
  status: string;
  notes: string;
  canDelete: boolean;
}

export function listAllTransactions(
  businessId: string,
  filters?: {
    type?: string;
    search?: string;
    limit?: number;
  }
): UnifiedTransactionItem[] {
  const db = getDb();
  const limit = Math.min(300, Math.max(20, filters?.limit ?? 150));

  const sales = db
    .prepare(
      `SELECT id, invoice_no, customer_name, invoice_date, total_amount, status, COALESCE(payment_status, '') as payment_status
       FROM sales_invoices
       WHERE business_id = ? AND status != 'cancelled'
       ORDER BY invoice_date DESC, created_at DESC LIMIT ?`
    )
    .all(businessId, limit) as Array<{
    id: string;
    invoice_no: string;
    customer_name: string;
    invoice_date: string;
    total_amount: number;
    status: string;
    payment_status: string;
  }>;

  const purchases = db
    .prepare(
      `SELECT id, bill_no, supplier_name, bill_date, total_amount, status, COALESCE(payment_status, '') as payment_status
       FROM purchase_invoices
       WHERE business_id = ? AND status != 'cancelled'
       ORDER BY bill_date DESC, created_at DESC LIMIT ?`
    )
    .all(businessId, limit) as Array<{
    id: string;
    bill_no: string;
    supplier_name: string;
    bill_date: string;
    total_amount: number;
    status: string;
    payment_status: string;
  }>;

  const customerPayments = db
    .prepare(
      `SELECT cp.id, cp.amount, cp.payment_method, cp.deposit_account, cp.reference_no,
              cp.payment_date, COALESCE(cp.notes, '') as notes, c.name as customer_name
       FROM customer_payments cp
       JOIN customers c ON c.id = cp.customer_id
       WHERE cp.business_id = ?
       ORDER BY cp.payment_date DESC, cp.created_at DESC LIMIT ?`
    )
    .all(businessId, limit) as Array<{
    id: string;
    amount: number;
    payment_method: string;
    deposit_account: string | null;
    reference_no: string | null;
    payment_date: string;
    notes: string;
    customer_name: string;
  }>;

  const supplierPayments = db
    .prepare(
      `SELECT sp.id, sp.amount, sp.payment_method, sp.source_account, sp.reference_no,
              sp.payment_date, COALESCE(sp.notes, '') as notes, s.name as supplier_name
       FROM supplier_payments sp
       JOIN suppliers s ON s.id = sp.supplier_id
       WHERE sp.business_id = ?
       ORDER BY sp.payment_date DESC, sp.created_at DESC LIMIT ?`
    )
    .all(businessId, limit) as Array<{
    id: string;
    amount: number;
    payment_method: string;
    source_account: string | null;
    reference_no: string | null;
    payment_date: string;
    notes: string;
    supplier_name: string;
  }>;

  const salesReturns = db
    .prepare(
      `SELECT sr.id, sr.product_name, sr.quantity, sr.refund_amount, sr.reason,
              substr(sr.created_at, 1, 10) as ret_date, inv.invoice_no
       FROM sales_returns sr
       JOIN sales_invoices inv ON inv.id = sr.invoice_id
       WHERE sr.business_id = ?
       ORDER BY sr.created_at DESC LIMIT ?`
    )
    .all(businessId, limit) as Array<{
    id: string;
    product_name: string;
    quantity: number;
    refund_amount: number;
    reason: string | null;
    ret_date: string;
    invoice_no: string;
  }>;

  const purchaseReturns = db
    .prepare(
      `SELECT pr.id, pr.product_name, pr.quantity, pr.refund_amount, pr.reason,
              substr(pr.created_at, 1, 10) as ret_date, pur.bill_no
       FROM purchase_returns pr
       JOIN purchase_invoices pur ON pur.id = pr.purchase_id
       WHERE pr.business_id = ?
       ORDER BY pr.created_at DESC LIMIT ?`
    )
    .all(businessId, limit) as Array<{
    id: string;
    product_name: string;
    quantity: number;
    refund_amount: number;
    reason: string | null;
    ret_date: string;
    bill_no: string;
  }>;

  const vouchers = db
    .prepare(
      `SELECT id, voucher_no, voucher_type, voucher_date, total_amount, status, COALESCE(narration, '') as narration
       FROM accounting_vouchers
       WHERE business_id = ? AND status != 'reversed'
         AND COALESCE(source_type, '') NOT IN (
           'sales_invoice', 'sales_invoice_cogs', 'purchase_invoice',
           'customer_payment', 'supplier_payment', 'invoice_payment', 'purchase_payment',
           'sales_return', 'sales_return_cogs', 'purchase_return',
           'opening_stock', 'stock_adjustment'
         )
       ORDER BY voucher_date DESC, created_at DESC LIMIT ?`
    )
    .all(businessId, limit) as Array<{
    id: string;
    voucher_no: string;
    voucher_type: string;
    voucher_date: string;
    total_amount: number;
    status: string;
    narration: string;
  }>;

  const expenses = db
    .prepare(
      `SELECT id, title, category, expense_date, amount, COALESCE(notes, '') as notes
       FROM expenses
       WHERE business_id = ?
       ORDER BY expense_date DESC, created_at DESC LIMIT ?`
    )
    .all(businessId, limit) as Array<{
    id: string;
    title: string;
    category: string;
    expense_date: string;
    amount: number;
    notes: string;
  }>;

  let combined: UnifiedTransactionItem[] = [
    ...sales.map((s) => ({
      id: s.id,
      category: "sale" as const,
      type: "sale",
      referenceNo: s.invoice_no,
      partyOrTitle: s.customer_name,
      date: s.invoice_date,
      amount: Number(s.total_amount || 0),
      status: s.payment_status || s.status,
      notes: "",
      canDelete: s.status !== "cancelled",
    })),
    ...purchases.map((p) => ({
      id: p.id,
      category: "purchase" as const,
      type: "purchase",
      referenceNo: p.bill_no,
      partyOrTitle: p.supplier_name,
      date: p.bill_date,
      amount: Number(p.total_amount || 0),
      status: p.payment_status || p.status,
      notes: "",
      canDelete: p.status !== "cancelled",
    })),
    ...customerPayments.map((cp) => ({
      id: cp.id,
      category: "customer_payment" as const,
      type: "customer_payment",
      referenceNo: cp.reference_no || cp.id.slice(0, 10).toUpperCase(),
      partyOrTitle: `${cp.customer_name} (${cp.deposit_account || cp.payment_method})`,
      date: cp.payment_date,
      amount: Number(cp.amount || 0),
      status: "received",
      notes: cp.notes,
      canDelete: true,
    })),
    ...supplierPayments.map((sp) => ({
      id: sp.id,
      category: "supplier_payment" as const,
      type: "supplier_payment",
      referenceNo: sp.reference_no || sp.id.slice(0, 10).toUpperCase(),
      partyOrTitle: `${sp.supplier_name} (${sp.source_account || sp.payment_method})`,
      date: sp.payment_date,
      amount: Number(sp.amount || 0),
      status: "paid",
      notes: sp.notes,
      canDelete: true,
    })),
    ...salesReturns.map((sr) => ({
      id: sr.id,
      category: "sales_return" as const,
      type: "sales_return",
      referenceNo: sr.invoice_no,
      partyOrTitle: `Return: ${sr.product_name} (${sr.quantity})`,
      date: sr.ret_date,
      amount: Number(sr.refund_amount || 0),
      status: "returned",
      notes: sr.reason || "",
      canDelete: false,
    })),
    ...purchaseReturns.map((pr) => ({
      id: pr.id,
      category: "purchase_return" as const,
      type: "purchase_return",
      referenceNo: pr.bill_no,
      partyOrTitle: `Return: ${pr.product_name} (${pr.quantity})`,
      date: pr.ret_date,
      amount: Number(pr.refund_amount || 0),
      status: "returned",
      notes: pr.reason || "",
      canDelete: false,
    })),
    ...vouchers.map((v) => ({
      id: v.id,
      category: "voucher" as const,
      type: v.voucher_type,
      referenceNo: v.voucher_no,
      partyOrTitle: v.narration || `${v.voucher_type.toUpperCase()} Voucher`,
      date: v.voucher_date,
      amount: Number(v.total_amount || 0),
      status: v.status,
      notes: v.narration,
      canDelete: v.status === "posted",
    })),
    ...expenses.map((e) => ({
      id: e.id,
      category: "expense" as const,
      type: "expense",
      referenceNo: e.category || "Expense",
      partyOrTitle: e.title,
      date: e.expense_date,
      amount: Number(e.amount || 0),
      status: "recorded",
      notes: e.notes,
      canDelete: true,
    })),
  ];

  const typeFilter = filters?.type?.trim().toLowerCase();
  if (typeFilter && typeFilter !== "all") {
    combined = combined.filter((item) => item.type.toLowerCase() === typeFilter);
  }

  const q = filters?.search?.trim().toLowerCase();
  if (q) {
    combined = combined.filter(
      (item) =>
        item.referenceNo.toLowerCase().includes(q) ||
        item.partyOrTitle.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
    );
  }

  combined.sort((a, b) => b.date.localeCompare(a.date));
  return combined.slice(0, limit);
}

export function getTransactionDetails(
  businessId: string,
  id: string,
  category: UnifiedTransactionCategory
) {
  const db = getDb();
  let header: Record<string, unknown> | null = null;
  let items: Array<Record<string, unknown>> = [];
  let sourceTypes: string[] = [];

  if (category === "sale") {
    header =
      (db
        .prepare("SELECT * FROM sales_invoices WHERE id = ? AND business_id = ?")
        .get(id, businessId) as Record<string, unknown> | undefined) || null;
    items = db
      .prepare("SELECT * FROM sales_items WHERE invoice_id = ? AND business_id = ?")
      .all(id, businessId) as Array<Record<string, unknown>>;
    sourceTypes = ["sales_invoice", "sales_invoice_cogs"];
  } else if (category === "purchase") {
    header =
      (db
        .prepare("SELECT * FROM purchase_invoices WHERE id = ? AND business_id = ?")
        .get(id, businessId) as Record<string, unknown> | undefined) || null;
    items = db
      .prepare("SELECT * FROM purchase_items WHERE purchase_id = ? AND business_id = ?")
      .all(id, businessId) as Array<Record<string, unknown>>;
    sourceTypes = ["purchase_invoice"];
  } else if (category === "customer_payment") {
    header =
      (db
        .prepare(
          `SELECT cp.*, c.name as customer_name
           FROM customer_payments cp
           JOIN customers c ON c.id = cp.customer_id
           WHERE cp.id = ? AND cp.business_id = ?`
        )
        .get(id, businessId) as Record<string, unknown> | undefined) || null;
    sourceTypes = ["customer_payment"];
  } else if (category === "supplier_payment") {
    header =
      (db
        .prepare(
          `SELECT sp.*, s.name as supplier_name
           FROM supplier_payments sp
           JOIN suppliers s ON s.id = sp.supplier_id
           WHERE sp.id = ? AND sp.business_id = ?`
        )
        .get(id, businessId) as Record<string, unknown> | undefined) || null;
    sourceTypes = ["supplier_payment"];
  } else if (category === "sales_return") {
    header =
      (db
        .prepare(
          `SELECT sr.*, si.invoice_no, si.customer_id, si.customer_name
           FROM sales_returns sr
           LEFT JOIN sales_invoices si ON si.id = sr.invoice_id
           WHERE sr.id = ? AND sr.business_id = ?`
        )
        .get(id, businessId) as Record<string, unknown> | undefined) || null;
    items = db
      .prepare(
        `SELECT sri.*, si.product_name, si.sku, si.unit
         FROM sales_return_items sri
         LEFT JOIN sales_items si ON si.id = sri.sales_item_id
         WHERE sri.return_id = ?`
      )
      .all(id) as Array<Record<string, unknown>>;
    sourceTypes = ["sales_return"];
  } else if (category === "purchase_return") {
    header =
      (db
        .prepare(
          `SELECT pr.*, pi.bill_no, pi.supplier_id, pi.supplier_name
           FROM purchase_returns pr
           LEFT JOIN purchase_invoices pi ON pi.id = pr.purchase_id
           WHERE pr.id = ? AND pr.business_id = ?`
        )
        .get(id, businessId) as Record<string, unknown> | undefined) || null;
    items = db
      .prepare(
        `SELECT pri.*, pi.product_name, pi.sku, pi.unit
         FROM purchase_return_items pri
         LEFT JOIN purchase_items pi ON pi.id = pri.purchase_item_id
         WHERE pri.return_id = ?`
      )
      .all(id) as Array<Record<string, unknown>>;
    sourceTypes = ["purchase_return"];
  } else if (category === "voucher") {
    header =
      (db
        .prepare("SELECT * FROM accounting_vouchers WHERE id = ? AND business_id = ?")
        .get(id, businessId) as Record<string, unknown> | undefined) || null;
  } else if (category === "expense") {
    header =
      (db
        .prepare("SELECT * FROM expenses WHERE id = ? AND business_id = ?")
        .get(id, businessId) as Record<string, unknown> | undefined) || null;
    sourceTypes = ["expense"];
  }

  let ledgerEntries: Array<Record<string, unknown>> = [];
  if (category === "voucher") {
    ledgerEntries = db
      .prepare(
        `SELECT e.*, l.name as ledger_name, l.code as ledger_code, v.voucher_no, v.status as voucher_status
         FROM accounting_entries e
         JOIN accounting_vouchers v ON v.id = e.voucher_id
         JOIN account_ledgers l ON l.id = e.ledger_id
         WHERE e.voucher_id = ? AND e.business_id = ?`
      )
      .all(id, businessId) as Array<Record<string, unknown>>;
  } else if (sourceTypes.length > 0) {
    const ph = sourceTypes.map(() => "?").join(", ");
    ledgerEntries = db
      .prepare(
        `SELECT e.*, l.name as ledger_name, l.code as ledger_code, v.voucher_no, v.status as voucher_status
         FROM accounting_entries e
         JOIN accounting_vouchers v ON v.id = e.voucher_id
         JOIN account_ledgers l ON l.id = e.ledger_id
         WHERE v.business_id = ? AND v.source_type IN (${ph}) AND v.source_id = ?`
      )
      .all(businessId, ...sourceTypes, id) as Array<Record<string, unknown>>;
  }

  let paymentHistory: Array<Record<string, unknown>> = [];
  if (category === "sale" && header?.customer_id) {
    paymentHistory = db
      .prepare(
        `SELECT id, amount, payment_method, deposit_account, reference_no, payment_date, notes
         FROM customer_payments
         WHERE business_id = ? AND customer_id = ?
         ORDER BY payment_date DESC, created_at DESC LIMIT 20`
      )
      .all(businessId, String(header.customer_id)) as Array<Record<string, unknown>>;
  } else if (category === "purchase" && header?.supplier_id) {
    paymentHistory = db
      .prepare(
        `SELECT id, amount, payment_method, source_account, reference_no, payment_date, notes
         FROM supplier_payments
         WHERE business_id = ? AND supplier_id = ?
         ORDER BY payment_date DESC, created_at DESC LIMIT 20`
      )
      .all(businessId, String(header.supplier_id)) as Array<Record<string, unknown>>;
  }

  const inventoryMovements = db
    .prepare(
      `SELECT sm.id, sm.product_id, p.name as product_name, p.sku, sm.movement_type,
              sm.quantity, sm.unit, sm.previous_qty, sm.resulting_qty, sm.notes, sm.created_at
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       WHERE sm.business_id = ? AND sm.reference_id = ?
       ORDER BY sm.created_at ASC`
    )
    .all(businessId, id) as Array<Record<string, unknown>>;

  const auditLogs = db
    .prepare(
      `SELECT id, user_name as actor_name, user_role as actor_role, action_type as action,
              entity_type, entity_id, description as reason, created_at
       FROM audit_logs
       WHERE business_id = ? AND entity_id = ?
       ORDER BY created_at DESC LIMIT 10`
    )
    .all(businessId, id) as Array<Record<string, unknown>>;

  let totalDebitPaise = 0;
  let totalCreditPaise = 0;
  for (const e of ledgerEntries) {
    totalDebitPaise += Number(e.debit_paise ?? Math.round(Number(e.debit || 0) * 100));
    totalCreditPaise += Number(e.credit_paise ?? Math.round(Number(e.credit || 0) * 100));
  }

  return {
    category,
    header: header ? { ...header } : null,
    items: items.map((i) => ({ ...i })),
    paymentHistory: paymentHistory.map((p) => ({ ...p })),
    inventoryMovements: inventoryMovements.map((m) => ({ ...m })),
    ledgerEntries: ledgerEntries.map((e) => ({ ...e })),
    journalSummary: {
      totalDebit: roundMoney(totalDebitPaise / 100),
      totalCredit: roundMoney(totalCreditPaise / 100),
      isBalanced: totalDebitPaise === totalCreditPaise,
      entryCount: ledgerEntries.length,
    },
    auditLogs: auditLogs.map((a) => ({ ...a })),
  };
}

export function deleteTransactionEverywhere(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: { id: string; category: UnifiedTransactionCategory; reason?: string }
) {
  const db = getDb();
  const reason = input.reason?.trim() || "Deleted from Unified Transactions";

  if (input.category === "sale") {
    cancelSalesInvoice(businessId, userId, userName, input.id, reason);
    reverseLinkedVouchers(db, {
      businessId,
      sourceTypes: ["sales_invoice", "sales_invoice_cogs"],
      sourceId: input.id,
      reason,
      userId,
      userName,
      userRole,
    });
    return { deleted: true, category: "sale", id: input.id };
  }

  if (input.category === "purchase") {
    deleteOrReversePurchase(businessId, userId, userName, input.id);
    reverseLinkedVouchers(db, {
      businessId,
      sourceTypes: ["purchase_invoice"],
      sourceId: input.id,
      reason,
      userId,
      userName,
      userRole,
    });
    return { deleted: true, category: "purchase", id: input.id };
  }

  if (input.category === "customer_payment") {
    const cp = db
      .prepare("SELECT * FROM customer_payments WHERE id = ? AND business_id = ?")
      .get(input.id, businessId) as
      | { id: string; customer_id: string; amount: number; reference_no: string | null }
      | undefined;
    if (!cp) throw new Error("Customer payment not found.");

    db.exec("BEGIN");
    try {
      const cust = db
        .prepare("SELECT balance FROM customers WHERE id = ? AND business_id = ?")
        .get(cp.customer_id, businessId) as { balance: number } | undefined;
      if (cust) {
        const nextBal = roundMoney(cust.balance + cp.amount);
        db.prepare(
          "UPDATE customers SET balance = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
        ).run(nextBal, cp.customer_id, businessId);
        db.prepare(
          `INSERT INTO customer_ledger (
             id, business_id, customer_id, payment_id, reference_no,
             entry_type, debit, credit, balance_after, notes
           ) VALUES (?, ?, ?, ?, ?, 'reversal', ?, 0, ?, ?)`
        ).run(
          `cl_${crypto.randomUUID()}`,
          businessId,
          cp.customer_id,
          cp.id,
          cp.reference_no || cp.id.slice(0, 12),
          cp.amount,
          nextBal,
          `Reversed customer payment (${reason})`
        );
      }

      reverseLinkedVouchers(db, {
        businessId,
        sourceTypes: ["customer_payment"],
        sourceId: cp.id,
        reason,
        userId,
        userName,
        userRole,
      });

      db.prepare("DELETE FROM customer_payments WHERE id = ? AND business_id = ?").run(
        cp.id,
        businessId
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return { deleted: true, category: "customer_payment", id: input.id };
  }

  if (input.category === "supplier_payment") {
    const sp = db
      .prepare("SELECT * FROM supplier_payments WHERE id = ? AND business_id = ?")
      .get(input.id, businessId) as
      | { id: string; supplier_id: string; amount: number; reference_no: string | null }
      | undefined;
    if (!sp) throw new Error("Supplier payment not found.");

    db.exec("BEGIN");
    try {
      const sup = db
        .prepare("SELECT balance FROM suppliers WHERE id = ? AND business_id = ?")
        .get(sp.supplier_id, businessId) as { balance: number } | undefined;
      if (sup) {
        const nextBal = roundMoney(sup.balance + sp.amount);
        db.prepare(
          "UPDATE suppliers SET balance = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
        ).run(nextBal, sp.supplier_id, businessId);
        db.prepare(
          `INSERT INTO supplier_ledger (
             id, business_id, supplier_id, reference_no,
             entry_type, debit, credit, balance_after, notes
           ) VALUES (?, ?, ?, ?, 'reversal', 0, ?, ?, ?)`
        ).run(
          `sl_${crypto.randomUUID()}`,
          businessId,
          sp.supplier_id,
          sp.reference_no || sp.id.slice(0, 12),
          sp.amount,
          nextBal,
          `Reversed supplier payment (${reason})`
        );
      }

      reverseLinkedVouchers(db, {
        businessId,
        sourceTypes: ["supplier_payment"],
        sourceId: sp.id,
        reason,
        userId,
        userName,
        userRole,
      });

      db.prepare("DELETE FROM supplier_payments WHERE id = ? AND business_id = ?").run(
        sp.id,
        businessId
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return { deleted: true, category: "supplier_payment", id: input.id };
  }

  if (input.category === "voucher") {
    reverseVoucher(db, {
      businessId,
      voucherId: input.id,
      reason,
      userId,
      userName,
      userRole,
    });
    return { deleted: true, category: "voucher", id: input.id };
  }

  if (input.category === "expense") {
    const exp = db
      .prepare("SELECT * FROM expenses WHERE id = ? AND business_id = ?")
      .get(input.id, businessId) as Record<string, unknown> | undefined;
    if (!exp) throw new Error("Expense not found.");

    db.exec("BEGIN");
    try {
      db.prepare("DELETE FROM expenses WHERE id = ? AND business_id = ?").run(
        input.id,
        businessId
      );
      reverseLinkedVouchers(db, {
        businessId,
        sourceTypes: ["expense"],
        sourceId: input.id,
        reason,
        userId,
        userName,
        userRole,
      });
      recordAuditEvent(db, {
        businessId,
        userId,
        userName,
        userRole,
        module: "payments",
        actionType: "Expense Deleted",
        entityType: "expense",
        entityId: input.id,
        description: `Deleted expense "${String(exp.title || "")}" (${String(exp.amount || 0)})`,
        beforeState: exp,
      });
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return { deleted: true, category: "expense", id: input.id };
  }

  // Keep reverseTransactionMovements import utilized cleanly if extended later
  void reverseTransactionMovements;
  throw new Error("Unsupported transaction category.");
}
