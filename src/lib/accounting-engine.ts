import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recordAuditEvent } from "./audit-service";

export type PrimaryGroup = "capital" | "assets" | "liabilities" | "income" | "expenses";
export type AccountNature = "debit" | "credit";
export type VoucherType =
  | "payment"
  | "receipt"
  | "contra"
  | "journal"
  | "sales"
  | "purchase"
  | "debit_note"
  | "credit_note";

export function toPaise(amount: number): number {
  return Math.round((Number(amount) + Number.EPSILON) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

const DEFAULT_GROUPS: Array<{
  code: string;
  name: string;
  primary: PrimaryGroup;
  nature: AccountNature;
}> = [
  { code: "CAP", name: "Capital Account", primary: "capital", nature: "credit" },
  { code: "OCAP", name: "Owner's Capital", primary: "capital", nature: "credit" },
  { code: "RE", name: "Retained Earnings", primary: "capital", nature: "credit" },
  { code: "RES", name: "Reserves & Surplus", primary: "capital", nature: "credit" },
  { code: "CA", name: "Current Assets", primary: "assets", nature: "debit" },
  { code: "FA", name: "Fixed Assets", primary: "assets", nature: "debit" },
  { code: "BANK", name: "Bank Accounts", primary: "assets", nature: "debit" },
  { code: "CASH", name: "Cash-in-Hand", primary: "assets", nature: "debit" },
  { code: "INV", name: "Inventory", primary: "assets", nature: "debit" },
  { code: "AR", name: "Sundry Debtors", primary: "assets", nature: "debit" },
  { code: "DEP", name: "Deposits", primary: "assets", nature: "debit" },
  { code: "LA", name: "Loans & Advances", primary: "assets", nature: "debit" },
  { code: "OAS", name: "Other Assets", primary: "assets", nature: "debit" },
  { code: "CL", name: "Current Liabilities", primary: "liabilities", nature: "credit" },
  { code: "AP", name: "Sundry Creditors", primary: "liabilities", nature: "credit" },
  { code: "TAX", name: "Duties & Taxes", primary: "liabilities", nature: "credit" },
  { code: "LOAN", name: "Loans", primary: "liabilities", nature: "credit" },
  { code: "OEXP", name: "Outstanding Expenses", primary: "liabilities", nature: "credit" },
  { code: "OLIB", name: "Other Liabilities", primary: "liabilities", nature: "credit" },
  { code: "DINC", name: "Direct Income", primary: "income", nature: "credit" },
  { code: "SALE", name: "Sales Accounts", primary: "income", nature: "credit" },
  { code: "IINC", name: "Indirect Income", primary: "income", nature: "credit" },
  { code: "INTI", name: "Interest Income", primary: "income", nature: "credit" },
  { code: "OINC", name: "Other Income", primary: "income", nature: "credit" },
  { code: "DEXP", name: "Direct Expenses", primary: "expenses", nature: "debit" },
  { code: "PUR", name: "Purchase Accounts", primary: "expenses", nature: "debit" },
  { code: "IEXP", name: "Indirect Expenses", primary: "expenses", nature: "debit" },
  { code: "SALX", name: "Salary Expenses", primary: "expenses", nature: "debit" },
  { code: "RENT", name: "Rent Expenses", primary: "expenses", nature: "debit" },
  { code: "ELEC", name: "Electricity Expenses", primary: "expenses", nature: "debit" },
  { code: "TRNS", name: "Transportation Expenses", primary: "expenses", nature: "debit" },
  { code: "OEX", name: "Other Expenses", primary: "expenses", nature: "debit" },
];

const SYSTEM_LEDGERS: Array<{
  systemKey: string;
  code: string;
  name: string;
  groupCode: string;
  openingType: AccountNature;
}> = [
  { systemKey: "cash_in_hand", code: "SYS-CASH", name: "Cash Account", groupCode: "CASH", openingType: "debit" },
  { systemKey: "sales_revenue", code: "SYS-SALES", name: "Sales Revenue", groupCode: "SALE", openingType: "credit" },
  { systemKey: "purchase_account", code: "SYS-PUR", name: "Purchase Account", groupCode: "PUR", openingType: "debit" },
  { systemKey: "accounts_receivable", code: "SYS-AR", name: "Sundry Debtors (Receivables)", groupCode: "AR", openingType: "debit" },
  { systemKey: "accounts_payable", code: "SYS-AP", name: "Sundry Creditors (Payables)", groupCode: "AP", openingType: "credit" },
  { systemKey: "output_gst", code: "SYS-OUT-GST", name: "Output GST Payable", groupCode: "TAX", openingType: "credit" },
  { systemKey: "input_gst", code: "SYS-IN-GST", name: "Input GST Credit", groupCode: "TAX", openingType: "debit" },
  { systemKey: "cogs", code: "SYS-COGS", name: "Cost of Goods Sold", groupCode: "DEXP", openingType: "debit" },
  { systemKey: "inventory_asset", code: "SYS-INV", name: "Inventory Stock", groupCode: "INV", openingType: "debit" },
  { systemKey: "owners_capital", code: "SYS-CAP", name: "Owner's Capital", groupCode: "OCAP", openingType: "credit" },
  { systemKey: "indirect_income", code: "SYS-IINC", name: "Other Income", groupCode: "IINC", openingType: "credit" },
  { systemKey: "indirect_expense", code: "SYS-IEXP", name: "General Expenses", groupCode: "IEXP", openingType: "debit" },
];

const DEFAULT_INCOME_CATEGORIES = [
  "Interest Income",
  "Commission Income",
  "Service Income",
  "Rental Income",
  "Other Income",
];

const DEFAULT_EXPENSE_CATEGORIES = [
  "Rent",
  "Electricity",
  "Internet",
  "Salary",
  "Transportation",
  "Maintenance",
  "Office Supplies",
  "Marketing",
  "Repairs",
  "Professional Fees",
  "Other Expenses",
];

export function initializeBusinessAccounting(db: DatabaseSync, businessId: string) {
  const insertGroup = db.prepare(
    `INSERT OR IGNORE INTO account_groups (
       id, business_id, name, code, primary_group, nature, is_system, is_active
     ) VALUES (?, ?, ?, ?, ?, ?, 1, 1)`
  );

  for (const g of DEFAULT_GROUPS) {
    insertGroup.run(
      `grp_${crypto.randomUUID()}`,
      businessId,
      g.name,
      g.code,
      g.primary,
      g.nature
    );
  }

  const groupRows = db
    .prepare("SELECT id, code FROM account_groups WHERE business_id = ?")
    .all(businessId) as Array<{ id: string; code: string }>;
  const groupByCode = new Map(groupRows.map((r) => [r.code, r.id]));

  const insertLedger = db.prepare(
    `INSERT OR IGNORE INTO account_ledgers (
       id, business_id, name, code, group_id, opening_balance, opening_type,
       system_key, is_system, is_active
     ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, 1, 1)`
  );

  for (const l of SYSTEM_LEDGERS) {
    const groupId = groupByCode.get(l.groupCode);
    if (!groupId) continue;
    insertLedger.run(
      `ldg_${crypto.randomUUID()}`,
      businessId,
      l.name,
      l.code,
      groupId,
      l.openingType,
      l.systemKey
    );
  }

  // Ensure default Cash Account exists
  const existingCash = db
    .prepare(
      "SELECT id FROM cash_bank_accounts WHERE business_id = ? AND account_kind = 'cash' LIMIT 1"
    )
    .get(businessId);
  if (!existingCash) {
    const cashLedger = db
      .prepare(
        "SELECT id FROM account_ledgers WHERE business_id = ? AND system_key = 'cash_in_hand'"
      )
      .get(businessId) as { id: string } | undefined;
    if (cashLedger) {
      db.prepare(
        `INSERT INTO cash_bank_accounts (
           id, business_id, ledger_id, account_kind, account_name, opening_balance, is_default, is_active
         ) VALUES (?, ?, ?, 'cash', 'Cash Account', 0, 1, 1)`
      ).run(`cba_${crypto.randomUUID()}`, businessId, cashLedger.id);
    }
  }

  // Default Income & Expense categories (idempotent check)
  const catCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM income_expense_categories WHERE business_id = ?")
      .get(businessId) as { c: number }
  ).c;
  if (catCount === 0) {
    const incLedger = db
      .prepare(
        "SELECT id FROM account_ledgers WHERE business_id = ? AND system_key = 'indirect_income'"
      )
      .get(businessId) as { id: string } | undefined;
    const expLedger = db
      .prepare(
        "SELECT id FROM account_ledgers WHERE business_id = ? AND system_key = 'indirect_expense'"
      )
      .get(businessId) as { id: string } | undefined;

    const insCat = db.prepare(
      `INSERT INTO income_expense_categories (
         id, business_id, kind, name, ledger_id, is_system, is_active
       ) VALUES (?, ?, ?, ?, ?, 1, 1)`
    );
    for (const c of DEFAULT_INCOME_CATEGORIES) {
      insCat.run(`cat_${crypto.randomUUID()}`, businessId, "income", c, incLedger?.id ?? null);
    }
    for (const c of DEFAULT_EXPENSE_CATEGORIES) {
      insCat.run(`cat_${crypto.randomUUID()}`, businessId, "expense", c, expLedger?.id ?? null);
    }
  }
}

export function getSystemLedgerId(
  db: DatabaseSync,
  businessId: string,
  systemKey: string
): string {
  initializeBusinessAccounting(db, businessId);
  const row = db
    .prepare(
      "SELECT id FROM account_ledgers WHERE business_id = ? AND system_key = ?"
    )
    .get(businessId, systemKey) as { id: string } | undefined;
  if (!row) throw new Error(`System ledger "${systemKey}" not found.`);
  return row.id;
}

const VOUCHER_PREFIX: Record<VoucherType, string> = {
  payment: "PMT",
  receipt: "RCT",
  contra: "CNT",
  journal: "JRN",
  sales: "SAL",
  purchase: "PUR",
  debit_note: "DBN",
  credit_note: "CRN",
};

export interface VoucherLineInput {
  ledgerId: string;
  debit?: number;
  credit?: number;
  costCentreId?: string | null;
  narration?: string;
}

export function postVoucher(
  db: DatabaseSync,
  params: {
    businessId: string;
    voucherType: VoucherType;
    voucherDate: string;
    lines: VoucherLineInput[];
    narration?: string;
    referenceNo?: string;
    sourceType?: string;
    sourceId?: string;
    status?: "draft" | "posted";
    idempotencyKey?: string;
    userId?: string;
    userName?: string;
    userRole?: string;
  }
) {
  initializeBusinessAccounting(db, params.businessId);

  if (params.idempotencyKey) {
    const dup = db
      .prepare(
        "SELECT id, voucher_no, total_amount, status FROM accounting_vouchers WHERE business_id = ? AND idempotency_key = ?"
      )
      .get(params.businessId, params.idempotencyKey) as
      | { id: string; voucher_no: string; total_amount: number; status: string }
      | undefined;
    if (dup) return { ...dup, idempotentHit: true };
  }

  if (!params.lines || params.lines.length < 2) {
    throw new Error("A double-entry voucher requires at least two ledger lines.");
  }

  let totalDebitPaise = 0;
  let totalCreditPaise = 0;

  const normalizedLines = params.lines.map((l) => {
    const dPaise = Math.max(0, toPaise(l.debit ?? 0));
    const cPaise = Math.max(0, toPaise(l.credit ?? 0));
    if (dPaise > 0 && cPaise > 0) {
      throw new Error("A single ledger line cannot have both debit and credit.");
    }
    if (dPaise === 0 && cPaise === 0) {
      throw new Error("Each ledger line must have a non-zero debit or credit.");
    }
    const ledgerExists = db
      .prepare(
        "SELECT id FROM account_ledgers WHERE id = ? AND business_id = ? AND is_active = 1"
      )
      .get(l.ledgerId, params.businessId);
    if (!ledgerExists) {
      throw new Error("Invalid or inactive ledger selected for voucher.");
    }
    totalDebitPaise += dPaise;
    totalCreditPaise += cPaise;
    return {
      ledgerId: l.ledgerId,
      costCentreId: l.costCentreId ?? null,
      debitPaise: dPaise,
      creditPaise: cPaise,
      debit: fromPaise(dPaise),
      credit: fromPaise(cPaise),
      narration: l.narration ?? params.narration ?? null,
    };
  });

  if (totalDebitPaise !== totalCreditPaise) {
    throw new Error(
      `Voucher is unbalanced: Debit ₹${fromPaise(totalDebitPaise)} ≠ Credit ₹${fromPaise(totalCreditPaise)}.`
    );
  }
  if (totalDebitPaise <= 0) {
    throw new Error("Voucher total amount must be greater than zero.");
  }

  const prefix = VOUCHER_PREFIX[params.voucherType];
  const countRow = db
    .prepare(
      "SELECT COUNT(*) as c FROM accounting_vouchers WHERE business_id = ? AND voucher_type = ?"
    )
    .get(params.businessId, params.voucherType) as { c: number };
  const seq = 1001 + (countRow.c ?? 0);
  const voucherNo = `${prefix}-${seq}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  const voucherId = `vch_${crypto.randomUUID()}`;
  const totalAmount = fromPaise(totalDebitPaise);
  const status = params.status ?? "posted";

  db.prepare(
    `INSERT INTO accounting_vouchers (
       id, business_id, voucher_no, voucher_type, voucher_date, total_amount,
       narration, reference_no, source_type, source_id, status,
       idempotency_key, created_by, created_by_name
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    voucherId,
    params.businessId,
    voucherNo,
    params.voucherType,
    params.voucherDate,
    totalAmount,
    params.narration ?? null,
    params.referenceNo ?? null,
    params.sourceType ?? null,
    params.sourceId ?? null,
    status,
    params.idempotencyKey ?? null,
    params.userId ?? null,
    params.userName ?? null
  );

  const insEntry = db.prepare(
    `INSERT INTO accounting_entries (
       id, business_id, voucher_id, ledger_id, cost_centre_id, entry_date,
       debit, credit, debit_paise, credit_paise, narration
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const line of normalizedLines) {
    insEntry.run(
      `ent_${crypto.randomUUID()}`,
      params.businessId,
      voucherId,
      line.ledgerId,
      line.costCentreId,
      params.voucherDate,
      line.debit,
      line.credit,
      line.debitPaise,
      line.creditPaise,
      line.narration
    );
  }

  recordAuditEvent(db, {
    businessId: params.businessId,
    userId: params.userId,
    userName: params.userName,
    userRole: params.userRole,
    module: "payments",
    actionType: status === "draft" ? "Draft Voucher Saved" : "Voucher Posted",
    entityType: "accounting_voucher",
    entityId: voucherId,
    transactionRef: voucherNo,
    description: `${params.voucherType.toUpperCase()} voucher ${voucherNo} for ₹${totalAmount}`,
    afterState: { voucherNo, voucherType: params.voucherType, totalAmount, status },
  });

  return { id: voucherId, voucher_no: voucherNo, total_amount: totalAmount, status, idempotentHit: false };
}

export function reverseVoucher(
  db: DatabaseSync,
  params: {
    businessId: string;
    voucherId: string;
    reason: string;
    userId: string;
    userName: string;
    userRole: string;
  }
) {
  if (!params.reason?.trim()) {
    throw new Error("A reversal reason is required.");
  }

  const orig = db
    .prepare("SELECT * FROM accounting_vouchers WHERE id = ? AND business_id = ?")
    .get(params.voucherId, params.businessId) as Record<string, unknown> | undefined;
  if (!orig) throw new Error("Voucher not found.");
  if (orig.status !== "posted") {
    throw new Error("Only posted vouchers can be reversed.");
  }

  const entries = db
    .prepare("SELECT * FROM accounting_entries WHERE voucher_id = ? AND business_id = ?")
    .all(params.voucherId, params.businessId) as Array<{
    ledger_id: string;
    cost_centre_id: string | null;
    debit: number;
    credit: number;
    narration: string | null;
  }>;

  const reversal = postVoucher(db, {
    businessId: params.businessId,
    voucherType: orig.voucher_type as VoucherType,
    voucherDate: new Date().toISOString().slice(0, 10),
    lines: entries.map((e) => ({
      ledgerId: e.ledger_id,
      costCentreId: e.cost_centre_id,
      debit: e.credit,
      credit: e.debit,
      narration: `Reversal of ${String(orig.voucher_no)}: ${params.reason.trim()}`,
    })),
    narration: `Reversal of ${String(orig.voucher_no)}: ${params.reason.trim()}`,
    referenceNo: String(orig.voucher_no),
    sourceType: "reversal",
    sourceId: params.voucherId,
    userId: params.userId,
    userName: params.userName,
    userRole: params.userRole,
  });

  db.prepare(
    `UPDATE accounting_vouchers
     SET status = 'reversed', reversed_voucher_id = ?, reversal_reason = ?, updated_at = datetime('now')
     WHERE id = ? AND business_id = ?`
  ).run(reversal.id, params.reason.trim(), params.voucherId, params.businessId);

  return reversal;
}
