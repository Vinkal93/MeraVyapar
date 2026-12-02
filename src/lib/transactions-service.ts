import { getDb } from "./db";
import { reverseVoucher } from "./accounting-engine";
import { recordAuditEvent } from "./audit-service";
import { deleteOrReversePurchase } from "./purchase-service";
import { cancelSalesInvoice } from "./sales-service";

export type UnifiedTransactionCategory = "sale" | "purchase" | "voucher" | "expense";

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
      `SELECT id, invoice_no, customer_name, invoice_date, total_amount, status, COALESCE(notes, '') as notes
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
    notes: string;
  }>;

  const purchases = db
    .prepare(
      `SELECT id, bill_no, supplier_name, bill_date, total_amount, status, COALESCE(notes, '') as notes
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
    notes: string;
  }>;

  const vouchers = db
    .prepare(
      `SELECT id, voucher_no, voucher_type, voucher_date, total_amount, status, COALESCE(narration, '') as narration
       FROM accounting_vouchers
       WHERE business_id = ? AND status != 'reversed' AND COALESCE(reference_type, '') NOT IN ('sales_invoice', 'purchase_invoice')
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
      status: s.status,
      notes: s.notes,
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
      status: p.status,
      notes: p.notes,
      canDelete: p.status !== "cancelled",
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
    // Also reverse any linked accounting voucher if present
    const linkedVouchers = db
      .prepare(
        "SELECT id FROM accounting_vouchers WHERE business_id = ? AND reference_type = 'sales_invoice' AND reference_id = ? AND status = 'posted'"
      )
      .all(businessId, input.id) as Array<{ id: string }>;
    for (const v of linkedVouchers) {
      reverseVoucher(db, { businessId, voucherId: v.id, reason, userId, userName, userRole });
    }
    return { deleted: true, category: "sale", id: input.id };
  }

  if (input.category === "purchase") {
    deleteOrReversePurchase(businessId, userId, userName, input.id);
    const linkedVouchers = db
      .prepare(
        "SELECT id FROM accounting_vouchers WHERE business_id = ? AND reference_type = 'purchase_invoice' AND reference_id = ? AND status = 'posted'"
      )
      .all(businessId, input.id) as Array<{ id: string }>;
    for (const v of linkedVouchers) {
      reverseVoucher(db, { businessId, voucherId: v.id, reason, userId, userName, userRole });
    }
    return { deleted: true, category: "purchase", id: input.id };
  }

  if (input.category === "voucher") {
    reverseVoucher(db, { businessId, voucherId: input.id, reason, userId, userName, userRole });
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

  throw new Error("Unsupported transaction category.");
}
