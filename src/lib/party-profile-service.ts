import crypto from "node:crypto";
import { getDb } from "./db";
import { recordAuditEvent } from "./audit-service";
import { roundMoney } from "./sales-calc";

export type PartyType = "customer" | "supplier";

export type CreditWarningStatus =
  | "Within Limit"
  | "Near Credit Limit"
  | "Over Limit"
  | "Overdue"
  | "Credit Blocked";

export interface PartyProfileResult {
  partyType: PartyType;
  header: {
    id: string;
    name: string;
    partyCode: string | null;
    contactPerson: string | null;
    phone: string | null;
    email: string | null;
    gstin: string | null;
    billingAddress: string | null;
    shippingAddress: string | null;
    state: string | null;
    pinCode: string | null;
    businessCategory: string | null;
    createdAt: string;
    isActive: boolean;
    balance: number;
  };
  kpis: {
    totalVolume: number;
    totalPayments: number;
    totalOutstanding: number;
    overdueAmount: number;
    advanceBalance: number;
    totalTransactions: number;
    lastTransactionDate: string | null;
    avgPaymentDelayDays: number;
  };
  creditProfile: {
    creditLimit: number;
    maxCreditDays: number;
    warningThresholdPct: number;
    blockCreditSales: boolean;
    paymentTerms: string;
    creditUtilizationPct: number;
    warningStatus: CreditWarningStatus;
    overdueCount: number;
    oldestOutstandingDate: string | null;
    paymentReliabilityPct: number;
    totalCreditVolume: number;
  };
  transactions: Array<{
    id: string;
    category: string;
    date: string;
    voucherNo: string;
    type: string;
    amount: number;
    paidAmount: number;
    pendingAmount: number;
    status: string;
  }>;
  invoices: Array<Record<string, unknown>>;
  payments: Array<Record<string, unknown>>;
  ledger: Array<{
    id: string;
    date: string;
    voucherNo: string;
    particular: string;
    debit: number;
    credit: number;
    runningBalance: number;
  }>;
  notes: Array<Record<string, unknown>>;
  documents: Array<Record<string, unknown>>;
  activityHistory: Array<Record<string, unknown>>;
}

export function getPartyProfile(
  businessId: string,
  partyType: PartyType,
  partyId: string
): PartyProfileResult | null {
  const db = getDb();
  const table = partyType === "customer" ? "customers" : "suppliers";
  const party = db
    .prepare(`SELECT * FROM ${table} WHERE id = ? AND business_id = ?`)
    .get(partyId, businessId) as Record<string, unknown> | undefined;
  if (!party) return null;

  const todayIso = new Date().toISOString().slice(0, 10);
  const balance = roundMoney(Number(party.balance || 0));
  const totalOutstanding = balance > 0 ? balance : 0;
  const advanceBalance = balance < 0 ? Math.abs(balance) : 0;

  let invoices: Array<Record<string, unknown>> = [];
  let payments: Array<Record<string, unknown>> = [];
  let totalVolume = 0;
  let totalCreditVolume = 0;
  let totalPayments = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let oldestOutstandingDate: string | null = null;
  let delaySum = 0;
  let delayCount = 0;

  if (partyType === "customer") {
    invoices = db
      .prepare(
        `SELECT id, invoice_no as voucher_no, invoice_date as tx_date, due_date, total_amount, paid_amount,
                COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as pending_amount,
                COALESCE(payment_status, status) as status, COALESCE(payment_status, 'unpaid') as payment_status
         FROM sales_invoices
         WHERE business_id = ? AND customer_id = ? AND status != 'cancelled'
         ORDER BY invoice_date DESC, created_at DESC`
      )
      .all(businessId, partyId) as Array<Record<string, unknown>>;

    payments = db
      .prepare(
        `SELECT id, payment_date, payment_method, deposit_account as account_name, reference_no, amount, notes
         FROM customer_payments
         WHERE business_id = ? AND customer_id = ?
         ORDER BY payment_date DESC, created_at DESC`
      )
      .all(businessId, partyId) as Array<Record<string, unknown>>;
  } else {
    invoices = db
      .prepare(
        `SELECT id, bill_no as voucher_no, bill_date as tx_date, due_date, total_amount, paid_amount,
                COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as pending_amount,
                COALESCE(payment_status, status) as status, COALESCE(payment_status, 'unpaid') as payment_status
         FROM purchase_invoices
         WHERE business_id = ? AND supplier_id = ? AND status != 'cancelled'
         ORDER BY bill_date DESC, created_at DESC`
      )
      .all(businessId, partyId) as Array<Record<string, unknown>>;

    payments = db
      .prepare(
        `SELECT id, payment_date, payment_method, source_account as account_name, reference_no, amount, notes
         FROM supplier_payments
         WHERE business_id = ? AND supplier_id = ?
         ORDER BY payment_date DESC, created_at DESC`
      )
      .all(businessId, partyId) as Array<Record<string, unknown>>;
  }

  for (const inv of invoices) {
    const amt = Number(inv.total_amount || 0);
    const pend = Number(inv.pending_amount || 0);
    totalVolume += amt;
    if (pend > 0 || inv.payment_status === "unpaid" || inv.payment_status === "partial") {
      totalCreditVolume += amt;
    }
    if (pend > 0) {
      const dt = String(inv.tx_date);
      if (!oldestOutstandingDate || dt < oldestOutstandingDate) {
        oldestOutstandingDate = dt;
      }
      const due = inv.due_date ? String(inv.due_date) : "";
      if (due && due < todayIso) {
        overdueAmount += pend;
        overdueCount += 1;
        const d = Math.floor((new Date(todayIso).getTime() - new Date(due).getTime()) / 86400000);
        if (d > 0) {
          delaySum += d;
          delayCount += 1;
        }
      }
    }
  }

  for (const p of payments) {
    totalPayments += Number(p.amount || 0);
  }

  const transactions = [
    ...invoices.map((i) => ({
      id: String(i.id),
      category: partyType === "customer" ? "sale" : "purchase",
      date: String(i.tx_date),
      voucherNo: String(i.voucher_no),
      type: partyType === "customer" ? "Sales Invoice" : "Purchase Bill",
      amount: roundMoney(Number(i.total_amount || 0)),
      paidAmount: roundMoney(Number(i.paid_amount || 0)),
      pendingAmount: roundMoney(Number(i.pending_amount || 0)),
      status: String(i.status || "confirmed"),
    })),
    ...payments.map((p) => ({
      id: String(p.id),
      category: partyType === "customer" ? "customer_payment" : "supplier_payment",
      date: String(p.payment_date),
      voucherNo: String(p.reference_no || "PAY"),
      type: partyType === "customer" ? "Receipt" : "Payment",
      amount: roundMoney(Number(p.amount || 0)),
      paidAmount: roundMoney(Number(p.amount || 0)),
      pendingAmount: 0,
      status: "posted",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const lastTransactionDate = transactions[0]?.date ?? null;

  // Running Balance Ledger (chronological)
  const chrono = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  let running = 0;
  const ledger = chrono.map((tx) => {
    const isDebit =
      (partyType === "customer" && tx.category === "sale") ||
      (partyType === "supplier" && tx.category === "supplier_payment");
    const debit = isDebit ? tx.amount : 0;
    const credit = isDebit ? 0 : tx.amount;
    running = roundMoney(running + (partyType === "customer" ? debit - credit : credit - debit));
    return {
      id: tx.id,
      date: tx.date,
      voucherNo: tx.voucherNo,
      particular: tx.type,
      debit,
      credit,
      runningBalance: running,
    };
  });

  // Credit Config
  const creditCfg = db
    .prepare(
      `SELECT * FROM party_credit_configs WHERE business_id = ? AND party_type = ? AND party_id = ?`
    )
    .get(businessId, partyType, partyId) as Record<string, unknown> | undefined;

  const creditLimit = Number(creditCfg?.credit_limit ?? party.credit_limit ?? 0);
  const maxCreditDays = Number(creditCfg?.max_credit_days ?? 30);
  const warningThresholdPct = Number(creditCfg?.warning_threshold_pct ?? 80);
  const blockCreditSales = Boolean(creditCfg?.block_credit_sales ?? 0);
  const paymentTerms = String(creditCfg?.payment_terms ?? "Net 30");

  const creditUtilizationPct =
    creditLimit > 0 ? Math.round((totalOutstanding / creditLimit) * 1000) / 10 : 0;

  let warningStatus: CreditWarningStatus = "Within Limit";
  if (blockCreditSales) warningStatus = "Credit Blocked";
  else if (overdueAmount > 0) warningStatus = "Overdue";
  else if (creditLimit > 0 && totalOutstanding > creditLimit) warningStatus = "Over Limit";
  else if (creditLimit > 0 && creditUtilizationPct >= warningThresholdPct) warningStatus = "Near Credit Limit";

  const onTimeCount = Math.max(0, invoices.length - overdueCount);
  const paymentReliabilityPct =
    invoices.length > 0 ? Math.round((onTimeCount / invoices.length) * 100) : 100;

  const notes = db
    .prepare(
      `SELECT * FROM party_notes WHERE business_id = ? AND party_type = ? AND party_id = ? ORDER BY created_at DESC`
    )
    .all(businessId, partyType, partyId) as Array<Record<string, unknown>>;

  const documents = db
    .prepare(
      `SELECT id, title, doc_type, file_name, mime_type, file_size, uploaded_by, created_at
       FROM party_documents WHERE business_id = ? AND party_type = ? AND party_id = ? ORDER BY created_at DESC`
    )
    .all(businessId, partyType, partyId) as Array<Record<string, unknown>>;

  const activityHistory = db
    .prepare(
      `SELECT id, user_name, action_type, description, created_at
       FROM audit_logs WHERE business_id = ? AND entity_id = ? ORDER BY created_at DESC LIMIT 25`
    )
    .all(businessId, partyId) as Array<Record<string, unknown>>;

  return {
    partyType,
    header: {
      id: String(party.id),
      name: String(party.name),
      partyCode: (party.party_code as string | null) ?? null,
      contactPerson: (party.contact_person as string | null) ?? null,
      phone: (party.phone as string | null) ?? null,
      email: (party.email as string | null) ?? null,
      gstin: (party.gstin as string | null) ?? null,
      billingAddress: (party.address as string | null) ?? null,
      shippingAddress: (party.shipping_address as string | null) ?? null,
      state: (party.state as string | null) ?? null,
      pinCode: (party.pin_code as string | null) ?? null,
      businessCategory: (party.business_category as string | null) ?? null,
      createdAt: String(party.created_at || ""),
      isActive: Boolean(party.is_active ?? 1),
      balance,
    },
    kpis: {
      totalVolume: roundMoney(totalVolume),
      totalPayments: roundMoney(totalPayments),
      totalOutstanding: roundMoney(totalOutstanding),
      overdueAmount: roundMoney(overdueAmount),
      advanceBalance: roundMoney(advanceBalance),
      totalTransactions: transactions.length,
      lastTransactionDate,
      avgPaymentDelayDays: delayCount > 0 ? Math.round(delaySum / delayCount) : 0,
    },
    creditProfile: {
      creditLimit,
      maxCreditDays,
      warningThresholdPct,
      blockCreditSales,
      paymentTerms,
      creditUtilizationPct,
      warningStatus,
      overdueCount,
      oldestOutstandingDate,
      paymentReliabilityPct,
      totalCreditVolume: roundMoney(totalCreditVolume),
    },
    transactions,
    invoices,
    payments,
    ledger,
    notes,
    documents,
    activityHistory,
  };
}

export function updatePartyCreditConfig(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    partyType: PartyType;
    partyId: string;
    creditLimit: number;
    maxCreditDays: number;
    warningThresholdPct: number;
    blockCreditSales: boolean;
    paymentTerms: string;
  }
) {
  const db = getDb();
  const limit = Math.max(0, Number(input.creditLimit || 0));
  const days = Math.max(0, Math.floor(Number(input.maxCreditDays || 30)));
  const warn = Math.min(100, Math.max(10, Number(input.warningThresholdPct || 80)));

  db.prepare(
    `INSERT INTO party_credit_configs (
       id, business_id, party_type, party_id, credit_limit, max_credit_days,
       warning_threshold_pct, block_credit_sales, payment_terms, updated_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(business_id, party_type, party_id) DO UPDATE SET
       credit_limit = excluded.credit_limit,
       max_credit_days = excluded.max_credit_days,
       warning_threshold_pct = excluded.warning_threshold_pct,
       block_credit_sales = excluded.block_credit_sales,
       payment_terms = excluded.payment_terms,
       updated_by = excluded.updated_by,
       updated_at = datetime('now')`
  ).run(
    `pcc_${crypto.randomUUID()}`,
    businessId,
    input.partyType,
    input.partyId,
    limit,
    days,
    warn,
    input.blockCreditSales ? 1 : 0,
    input.paymentTerms || "Net 30",
    userId
  );

  if (input.partyType === "customer") {
    db.prepare("UPDATE customers SET credit_limit = ? WHERE id = ? AND business_id = ?").run(
      limit,
      input.partyId,
      businessId
    );
  }

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: input.partyType === "customer" ? "customers" : "suppliers",
    actionType: "credit_config_updated",
    entityType: input.partyType,
    entityId: input.partyId,
    description: `Updated credit limit to ₹${limit} (${days} days, block=${input.blockCreditSales})`,
  });
}

export function addPartyNote(
  businessId: string,
  userId: string,
  userName: string,
  input: {
    partyType: PartyType;
    partyId: string;
    noteType?: string;
    content: string;
    followUpDate?: string;
  }
) {
  if (!input.content.trim()) throw new Error("Note content is required.");
  const db = getDb();
  const id = `pnote_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO party_notes (id, business_id, party_type, party_id, note_type, content, follow_up_date, created_by, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    businessId,
    input.partyType,
    input.partyId,
    input.noteType || "note",
    input.content.trim(),
    input.followUpDate || null,
    userId,
    userName
  );
  return db.prepare("SELECT * FROM party_notes WHERE id = ?").get(id);
}

export function addPartyDocument(
  businessId: string,
  userId: string,
  input: {
    partyType: PartyType;
    partyId: string;
    title: string;
    docType?: string;
    fileName: string;
    mimeType?: string;
    fileSize?: number;
    dataUrl?: string;
  }
) {
  if (!input.title.trim() || !input.fileName.trim()) {
    throw new Error("Document title and file name are required.");
  }
  const db = getDb();
  const id = `pdoc_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO party_documents (id, business_id, party_type, party_id, title, doc_type, file_name, mime_type, file_size, data_url, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    businessId,
    input.partyType,
    input.partyId,
    input.title.trim(),
    input.docType || "general",
    input.fileName.trim(),
    input.mimeType || "application/octet-stream",
    Number(input.fileSize || 0),
    input.dataUrl || null,
    userId
  );
  return db.prepare("SELECT id, title, doc_type, file_name, mime_type, file_size, created_at FROM party_documents WHERE id = ?").get(id);
}

export function togglePartyActive(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  partyType: PartyType,
  partyId: string,
  isActive: boolean
) {
  const db = getDb();
  const table = partyType === "customer" ? "customers" : "suppliers";
  db.prepare(`UPDATE ${table} SET is_active = ? WHERE id = ? AND business_id = ?`).run(
    isActive ? 1 : 0,
    partyId,
    businessId
  );
  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: partyType === "customer" ? "customers" : "suppliers",
    actionType: isActive ? "party_restored" : "party_archived",
    entityType: partyType,
    entityId: partyId,
    description: `${partyType} ${isActive ? "restored" : "archived"}`,
  });
}
