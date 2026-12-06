import crypto from "node:crypto";
import { getDb } from "./db";
import { recordAuditEvent } from "./audit-service";
import { maskAccountNumber } from "./settings-service";
import {
  fromPaise,
  getSystemLedgerId,
  initializeBusinessAccounting,
  postVoucher,
  reverseVoucher,
  toPaise,
  type AccountNature,
  type PrimaryGroup,
  type VoucherLineInput,
  type VoucherType,
} from "./accounting-engine";

function computeLedgerNetPaise(
  openingBalance: number,
  openingType: AccountNature,
  debitPaise: number,
  creditPaise: number
): { closingBalance: number; closingSide: AccountNature; signedDebitPaise: number } {
  const openPaise = toPaise(Math.abs(openingBalance));
  const openSigned = openingType === "debit" ? openPaise : -openPaise;
  const net = openSigned + debitPaise - creditPaise;
  return {
    closingBalance: fromPaise(Math.abs(net)),
    closingSide: net >= 0 ? "debit" : "credit",
    signedDebitPaise: net,
  };
}

export function listAccountGroups(businessId: string) {
  const db = getDb();
  initializeBusinessAccounting(db, businessId);
  const rows = db
    .prepare(
      `SELECT g.*, p.name as parent_name,
              (SELECT COUNT(*) FROM account_ledgers l WHERE l.group_id = g.id AND l.is_active = 1) as ledger_count
       FROM account_groups g
       LEFT JOIN account_groups p ON p.id = g.parent_id
       WHERE g.business_id = ?
       ORDER BY g.primary_group ASC, g.name ASC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function createAccountGroup(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    name: string;
    code: string;
    parentId?: string | null;
    primaryGroup: PrimaryGroup;
    nature: AccountNature;
    description?: string;
  }
) {
  if (!input.name?.trim() || !input.code?.trim()) {
    throw new Error("Group name and unique code are required.");
  }
  const db = getDb();
  initializeBusinessAccounting(db, businessId);

  const code = input.code.trim().toUpperCase();
  const dup = db
    .prepare("SELECT id FROM account_groups WHERE business_id = ? AND code = ?")
    .get(businessId, code);
  if (dup) throw new Error(`Account group code "${code}" already exists.`);

  if (input.parentId) {
    const parent = db
      .prepare("SELECT id FROM account_groups WHERE id = ? AND business_id = ?")
      .get(input.parentId, businessId);
    if (!parent) throw new Error("Parent account group not found.");
  }

  const id = `grp_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO account_groups (
       id, business_id, name, code, parent_id, primary_group, nature, description, is_system, is_active
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
  ).run(
    id,
    businessId,
    input.name.trim(),
    code,
    input.parentId || null,
    input.primaryGroup,
    input.nature,
    input.description?.trim() || null
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Account Group Created",
    entityType: "account_group",
    entityId: id,
    description: `Created account group ${input.name.trim()} (${code})`,
  });

  return { id };
}

export function updateAccountGroup(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  groupId: string,
  input: { name?: string; parentId?: string | null; description?: string; isActive?: boolean }
) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM account_groups WHERE id = ? AND business_id = ?")
    .get(groupId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Account group not found.");

  // Circular parent check
  if (input.parentId) {
    if (input.parentId === groupId) {
      throw new Error("An account group cannot be its own parent.");
    }
    let cursor: string | null = input.parentId;
    while (cursor) {
      const p = db
        .prepare("SELECT parent_id FROM account_groups WHERE id = ? AND business_id = ?")
        .get(cursor, businessId) as { parent_id: string | null } | undefined;
      if (!p) break;
      if (p.parent_id === groupId) {
        throw new Error("Circular account group hierarchy is not allowed.");
      }
      cursor = p.parent_id;
    }
  }

  if (input.isActive === false) {
    const activeLedgers = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM account_ledgers WHERE group_id = ? AND business_id = ? AND is_active = 1"
        )
        .get(groupId, businessId) as { c: number }
    ).c;
    if (activeLedgers > 0) {
      throw new Error("Cannot deactivate an account group that has active ledgers.");
    }
  }

  db.prepare(
    `UPDATE account_groups
     SET name = ?, parent_id = ?, description = ?, is_active = ?
     WHERE id = ? AND business_id = ?`
  ).run(
    input.name !== undefined ? input.name.trim() : String(existing.name),
    input.parentId !== undefined ? input.parentId : existing.parent_id,
    input.description !== undefined ? input.description.trim() : existing.description,
    input.isActive !== undefined ? (input.isActive ? 1 : 0) : Number(existing.is_active),
    groupId,
    businessId
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Account Group Updated",
    entityType: "account_group",
    entityId: groupId,
    description: `Updated account group ${String(existing.name)}`,
  });
}

export function listLedgers(businessId: string): Array<Record<string, unknown>> {
  const db = getDb();
  initializeBusinessAccounting(db, businessId);
  const rows = db
    .prepare(
      `SELECT l.*, g.name as group_name, g.primary_group, g.nature as group_nature,
              COALESCE(SUM(CASE WHEN v.status IN ('posted', 'reversed') THEN e.debit_paise ELSE 0 END), 0) as total_debit_paise,
              COALESCE(SUM(CASE WHEN v.status IN ('posted', 'reversed') THEN e.credit_paise ELSE 0 END), 0) as total_credit_paise
       FROM account_ledgers l
       JOIN account_groups g ON g.id = l.group_id
       LEFT JOIN accounting_entries e ON e.ledger_id = l.id AND e.business_id = l.business_id
       LEFT JOIN accounting_vouchers v ON v.id = e.voucher_id
       WHERE l.business_id = ?
       GROUP BY l.id
       ORDER BY g.primary_group ASC, l.name ASC`
    )
    .all(businessId) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const dPaise = Number(r.total_debit_paise ?? 0);
    const cPaise = Number(r.total_credit_paise ?? 0);
    const bal = computeLedgerNetPaise(
      Number(r.opening_balance ?? 0),
      (r.opening_type as AccountNature) || "debit",
      dPaise,
      cPaise
    );
    return {
      ...r,
      account_number: maskAccountNumber(r.account_number as string | null),
      total_debit: fromPaise(dPaise),
      total_credit: fromPaise(cPaise),
      current_balance: bal.closingBalance,
      current_side: bal.closingSide,
    };
  });
}

export function createLedger(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    name: string;
    code: string;
    groupId: string;
    openingBalance?: number;
    openingType?: AccountNature;
    openingDate?: string;
    gstin?: string;
    address?: string;
    phone?: string;
    email?: string;
    notes?: string;
  }
) {
  if (!input.name?.trim() || !input.code?.trim() || !input.groupId) {
    throw new Error("Ledger name, code, and parent group are required.");
  }
  const db = getDb();
  initializeBusinessAccounting(db, businessId);

  const biz = db
    .prepare("SELECT plan FROM businesses WHERE id = ?")
    .get(businessId) as { plan: string } | undefined;
  const ledgerCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM account_ledgers WHERE business_id = ? AND is_active = 1")
      .get(businessId) as { c: number }
  ).c;
  const maxLedgers = biz?.plan === "pro" ? 10000 : 150;
  if (ledgerCount >= maxLedgers) {
    throw new Error(`Ledger limit (${maxLedgers}) reached for your current plan.`);
  }

  const code = input.code.trim().toUpperCase();
  const dup = db
    .prepare("SELECT id FROM account_ledgers WHERE business_id = ? AND code = ?")
    .get(businessId, code);
  if (dup) throw new Error(`Ledger code "${code}" already exists.`);

  const grp = db
    .prepare("SELECT id, nature FROM account_groups WHERE id = ? AND business_id = ?")
    .get(input.groupId, businessId) as { id: string; nature: AccountNature } | undefined;
  if (!grp) throw new Error("Parent account group not found.");

  const id = `ldg_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO account_ledgers (
       id, business_id, name, code, group_id, opening_balance, opening_type,
       opening_date, gstin, address, phone, email, notes, is_system, is_active
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
  ).run(
    id,
    businessId,
    input.name.trim(),
    code,
    input.groupId,
    Math.max(0, Number(input.openingBalance ?? 0)),
    input.openingType ?? grp.nature,
    input.openingDate || new Date().toISOString().slice(0, 10),
    input.gstin?.trim().toUpperCase() || null,
    input.address?.trim() || null,
    input.phone?.trim() || null,
    input.email?.trim() || null,
    input.notes?.trim() || null
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Ledger Created",
    entityType: "account_ledger",
    entityId: id,
    description: `Created ledger ${input.name.trim()} (${code})`,
  });

  return { id };
}

export function getLedgerStatement(
  businessId: string,
  ledgerId: string,
  startDate?: string,
  endDate?: string
) {
  const db = getDb();
  const ledger = db
    .prepare(
      `SELECT l.*, g.name as group_name, g.primary_group, g.nature as group_nature
       FROM account_ledgers l
       JOIN account_groups g ON g.id = l.group_id
       WHERE l.id = ? AND l.business_id = ?`
    )
    .get(ledgerId, businessId) as Record<string, unknown> | undefined;
  if (!ledger) throw new Error("Ledger not found.");

  const where = ["e.business_id = ?", "e.ledger_id = ?", "v.status IN ('posted', 'reversed')"];
  const params: Array<string> = [businessId, ledgerId];
  if (startDate && endDate) {
    where.push("e.entry_date BETWEEN ? AND ?");
    params.push(startDate, endDate);
  }

  const rows = db
    .prepare(
      `SELECT e.*, v.voucher_no, v.voucher_type, v.narration as voucher_narration
       FROM accounting_entries e
       JOIN accounting_vouchers v ON v.id = e.voucher_id
       WHERE ${where.join(" AND ")}
       ORDER BY e.entry_date ASC, e.rowid ASC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const openVal = Number(ledger.opening_balance ?? 0);
  const openType = (ledger.opening_type as AccountNature) || "debit";
  let runningPaise =
    openType === "debit" ? toPaise(openVal) : -toPaise(openVal);
  let totalDebitPaise = 0;
  let totalCreditPaise = 0;

  const entries: Array<Record<string, unknown>> = rows.map((r) => {
    const dp = Number(r.debit_paise ?? 0);
    const cp = Number(r.credit_paise ?? 0);
    totalDebitPaise += dp;
    totalCreditPaise += cp;
    runningPaise += dp - cp;
    return {
      ...r,
      running_balance: fromPaise(Math.abs(runningPaise)),
      running_side: runningPaise >= 0 ? "Dr" : "Cr",
    };
  });

  return {
    ledger: {
      ...ledger,
      account_number: maskAccountNumber(ledger.account_number as string | null),
    },
    totalDebit: fromPaise(totalDebitPaise),
    totalCredit: fromPaise(totalCreditPaise),
    closingBalance: fromPaise(Math.abs(runningPaise)),
    closingSide: runningPaise >= 0 ? "Dr" : "Cr",
    entries,
  };
}

export function listCashBankAccounts(businessId: string): Array<Record<string, unknown>> {
  const db = getDb();
  initializeBusinessAccounting(db, businessId);
  const rows = db
    .prepare(
      `SELECT cb.*, l.opening_balance as ledger_opening, l.opening_type,
              COALESCE(SUM(CASE WHEN v.status IN ('posted', 'reversed') THEN e.debit_paise ELSE 0 END), 0) as debit_paise,
              COALESCE(SUM(CASE WHEN v.status IN ('posted', 'reversed') THEN e.credit_paise ELSE 0 END), 0) as credit_paise
       FROM cash_bank_accounts cb
       JOIN account_ledgers l ON l.id = cb.ledger_id
       LEFT JOIN accounting_entries e ON e.ledger_id = cb.ledger_id AND e.business_id = cb.business_id
       LEFT JOIN accounting_vouchers v ON v.id = e.voucher_id
       WHERE cb.business_id = ? AND cb.is_active = 1
       GROUP BY cb.id
       ORDER BY cb.account_kind ASC, cb.is_default DESC, cb.account_name ASC`
    )
    .all(businessId) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const bal = computeLedgerNetPaise(
      Number(r.ledger_opening ?? r.opening_balance ?? 0),
      (r.opening_type as AccountNature) || "debit",
      Number(r.debit_paise ?? 0),
      Number(r.credit_paise ?? 0)
    );
    return {
      ...r,
      account_number_masked: maskAccountNumber(r.account_number as string | null),
      account_number: maskAccountNumber(r.account_number as string | null),
      current_balance:
        bal.closingSide === "debit" ? bal.closingBalance : -bal.closingBalance,
    };
  });
}

export function createCashBankAccount(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    accountKind: "cash" | "bank";
    accountName: string;
    bankName?: string;
    accountHolder?: string;
    accountNumber?: string;
    ifsc?: string;
    branch?: string;
    accountType?: string;
    openingBalance?: number;
    openingDate?: string;
  }
) {
  if (!input.accountName?.trim()) {
    throw new Error("Account name is required.");
  }
  const db = getDb();
  initializeBusinessAccounting(db, businessId);

  const groupCode = input.accountKind === "cash" ? "CASH" : "BANK";
  const grp = db
    .prepare("SELECT id FROM account_groups WHERE business_id = ? AND code = ?")
    .get(businessId, groupCode) as { id: string } | undefined;
  if (!grp) throw new Error("Account group not found.");

  const ledgerId = `ldg_${crypto.randomUUID()}`;
  const ledgerCode = `${groupCode}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  const openBal = Math.max(0, Number(input.openingBalance ?? 0));

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO account_ledgers (
         id, business_id, name, code, group_id, opening_balance, opening_type,
         opening_date, bank_name, account_number, ifsc, branch, is_system, is_active
       ) VALUES (?, ?, ?, ?, ?, ?, 'debit', ?, ?, ?, ?, ?, 0, 1)`
    ).run(
      ledgerId,
      businessId,
      input.accountName.trim(),
      ledgerCode,
      grp.id,
      openBal,
      input.openingDate || new Date().toISOString().slice(0, 10),
      input.bankName?.trim() || null,
      input.accountNumber?.trim() || null,
      input.ifsc?.trim().toUpperCase() || null,
      input.branch?.trim() || null
    );

    const id = `cba_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO cash_bank_accounts (
         id, business_id, ledger_id, account_kind, account_name, bank_name,
         account_holder, account_number, ifsc, branch, account_type,
         opening_balance, opening_date, is_default, is_active
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
    ).run(
      id,
      businessId,
      ledgerId,
      input.accountKind,
      input.accountName.trim(),
      input.bankName?.trim() || null,
      input.accountHolder?.trim() || null,
      input.accountNumber?.trim() || null,
      input.ifsc?.trim().toUpperCase() || null,
      input.branch?.trim() || null,
      input.accountType || "current",
      openBal,
      input.openingDate || new Date().toISOString().slice(0, 10)
    );
    db.exec("COMMIT");

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      userRole,
      module: "payments",
      actionType: `${input.accountKind === "cash" ? "Cash" : "Bank"} Account Created`,
      entityType: "cash_bank_account",
      entityId: id,
      description: `Created ${input.accountKind} account ${input.accountName.trim()}`,
    });

    return { id, ledgerId };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function listCostCentres(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM cost_centres WHERE business_id = ? ORDER BY name ASC")
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function createCostCentre(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: { name: string; code: string; category?: string; description?: string }
) {
  if (!input.name?.trim() || !input.code?.trim()) {
    throw new Error("Cost centre name and code are required.");
  }
  const db = getDb();
  const id = `cc_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO cost_centres (id, business_id, name, code, category, description, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  ).run(
    id,
    businessId,
    input.name.trim(),
    input.code.trim().toUpperCase(),
    input.category?.trim() || "Department",
    input.description?.trim() || null
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Cost Centre Created",
    entityType: "cost_centre",
    entityId: id,
    description: `Created cost centre ${input.name.trim()}`,
  });
  return { id };
}

export function listIncomeExpenseCategories(businessId: string, kind?: "income" | "expense") {
  const db = getDb();
  initializeBusinessAccounting(db, businessId);
  const rows = kind
    ? (db
        .prepare(
          "SELECT * FROM income_expense_categories WHERE business_id = ? AND kind = ? AND is_active = 1 ORDER BY name ASC"
        )
        .all(businessId, kind) as Array<Record<string, unknown>>)
    : (db
        .prepare(
          "SELECT * FROM income_expense_categories WHERE business_id = ? AND is_active = 1 ORDER BY kind ASC, name ASC"
        )
        .all(businessId) as Array<Record<string, unknown>>);
  return rows.map((r) => ({ ...r }));
}

export function recordIncome(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    incomeDate: string;
    category: string;
    incomeLedgerId?: string;
    receiveLedgerId: string;
    amount: number;
    referenceNo?: string;
    description: string;
    costCentreId?: string;
    idempotencyKey?: string;
  }
) {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Income amount must be greater than zero.");
  }
  const db = getDb();
  initializeBusinessAccounting(db, businessId);
  const incLedgerId =
    input.incomeLedgerId || getSystemLedgerId(db, businessId, "indirect_income");

  return postVoucher(db, {
    businessId,
    voucherType: "receipt",
    voucherDate: input.incomeDate || new Date().toISOString().slice(0, 10),
    lines: [
      { ledgerId: input.receiveLedgerId, debit: amount, costCentreId: input.costCentreId },
      { ledgerId: incLedgerId, credit: amount, costCentreId: input.costCentreId },
    ],
    narration: `${input.category}: ${input.description}`,
    referenceNo: input.referenceNo,
    sourceType: "income",
    idempotencyKey: input.idempotencyKey,
    userId,
    userName,
    userRole,
  });
}

export function recordExpense(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    expenseDate: string;
    category: string;
    expenseLedgerId?: string;
    paymentLedgerId: string;
    amount: number;
    gstAmount?: number;
    itcEligible?: boolean;
    vendorName?: string;
    referenceNo?: string;
    description: string;
    costCentreId?: string;
    idempotencyKey?: string;
  }
) {
  const amount = Number(input.amount);
  const gstAmount = Math.max(0, Number(input.gstAmount ?? 0));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Expense amount must be greater than zero.");
  }
  const db = getDb();
  initializeBusinessAccounting(db, businessId);

  const expLedgerId =
    input.expenseLedgerId || getSystemLedgerId(db, businessId, "indirect_expense");
  const lines: VoucherLineInput[] = [];
  if (gstAmount > 0 && input.itcEligible) {
    const netExp = fromPaise(toPaise(amount) - toPaise(gstAmount));
    if (netExp <= 0) throw new Error("GST amount cannot exceed total expense amount.");
    lines.push({ ledgerId: expLedgerId, debit: netExp, costCentreId: input.costCentreId });
    lines.push({
      ledgerId: getSystemLedgerId(db, businessId, "input_gst"),
      debit: gstAmount,
    });
  } else {
    lines.push({ ledgerId: expLedgerId, debit: amount, costCentreId: input.costCentreId });
  }
  lines.push({ ledgerId: input.paymentLedgerId, credit: amount });

  db.exec("BEGIN");
  try {
    const voucher = postVoucher(db, {
      businessId,
      voucherType: "payment",
      voucherDate: input.expenseDate || new Date().toISOString().slice(0, 10),
      lines,
      narration: `${input.category}: ${input.description}`,
      referenceNo: input.referenceNo,
      sourceType: "expense",
      idempotencyKey: input.idempotencyKey,
      userId,
      userName,
      userRole,
    });

    if (!voucher.idempotentHit) {
      db.prepare(
        `INSERT INTO expenses (
           id, business_id, title, amount, expense_date, category, ledger_id,
           payment_account_id, vendor_name, reference_no, gst_amount, itc_eligible,
           cost_centre_id, voucher_id, status, notes, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?)`
      ).run(
        `exp_${crypto.randomUUID()}`,
        businessId,
        input.description.trim() || input.category,
        amount,
        input.expenseDate || new Date().toISOString().slice(0, 10),
        input.category,
        expLedgerId,
        input.paymentLedgerId,
        input.vendorName ?? null,
        input.referenceNo ?? null,
        gstAmount,
        input.itcEligible ? 1 : 0,
        input.costCentreId ?? null,
        voucher.id,
        input.description,
        userId
      );
    }

    db.exec("COMMIT");
    return voucher;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function listExpenses(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*, v.voucher_no
       FROM expenses e
       LEFT JOIN accounting_vouchers v ON v.id = e.voucher_id
       WHERE e.business_id = ?
       ORDER BY e.expense_date DESC, e.created_at DESC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function listVouchers(
  businessId: string,
  filters: { type?: string; status?: string; limit?: number } = {}
) {
  const db = getDb();
  const where = ["business_id = ?"];
  const params: Array<string | number> = [businessId];
  if (filters.type && filters.type !== "all") {
    where.push("voucher_type = ?");
    params.push(filters.type);
  }
  if (filters.status && filters.status !== "all") {
    where.push("status = ?");
    params.push(filters.status);
  }
  const rows = db
    .prepare(
      `SELECT * FROM accounting_vouchers
       WHERE ${where.join(" AND ")}
       ORDER BY voucher_date DESC, created_at DESC
       LIMIT ?`
    )
    .all(...params, filters.limit ?? 50) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function createManualVoucher(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    voucherType: VoucherType;
    voucherDate: string;
    lines: VoucherLineInput[];
    narration?: string;
    referenceNo?: string;
    status?: "draft" | "posted";
    idempotencyKey?: string;
  }
) {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const res = postVoucher(db, {
      businessId,
      ...input,
      sourceType: "manual",
      userId,
      userName,
      userRole,
    });
    db.exec("COMMIT");
    return res;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function reversePostedVoucher(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  voucherId: string,
  reason: string
) {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const rev = reverseVoucher(db, {
      businessId,
      voucherId,
      reason,
      userId,
      userName,
      userRole,
    });
    db.exec("COMMIT");
    return rev;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function reconcileBankEntries(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    bankAccountId: string;
    reconDate: string;
    statementOpening: number;
    statementClosing: number;
    matchedEntryIds: string[];
    notes?: string;
  }
) {
  const db = getDb();
  const bank = db
    .prepare(
      "SELECT * FROM cash_bank_accounts WHERE id = ? AND business_id = ?"
    )
    .get(input.bankAccountId, businessId) as Record<string, unknown> | undefined;
  if (!bank) throw new Error("Bank account not found.");

  db.exec("BEGIN");
  try {
    for (const eid of input.matchedEntryIds) {
      db.prepare(
        `UPDATE accounting_entries
         SET reconciled = 1, reconciliation_date = ?
         WHERE id = ? AND business_id = ? AND ledger_id = ?`
      ).run(input.reconDate, eid, businessId, String(bank.ledger_id));
    }

    const ledgerSt = getLedgerStatement(businessId, String(bank.ledger_id));
    const bookClosing =
      ledgerSt.closingSide === "Dr"
        ? ledgerSt.closingBalance
        : -ledgerSt.closingBalance;
    const diff = fromPaise(toPaise(input.statementClosing) - toPaise(bookClosing));

    const unmatchedCount = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM accounting_entries e
           JOIN accounting_vouchers v ON v.id = e.voucher_id
           WHERE e.business_id = ? AND e.ledger_id = ? AND v.status IN ('posted', 'reversed') AND e.reconciled = 0`
        )
        .get(businessId, String(bank.ledger_id)) as { c: number }
    ).c;

    const id = `brec_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO bank_reconciliations (
         id, business_id, bank_account_id, recon_date, statement_opening,
         statement_closing, book_closing, difference, matched_count,
         unmatched_count, notes, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      businessId,
      input.bankAccountId,
      input.reconDate,
      input.statementOpening,
      input.statementClosing,
      bookClosing,
      diff,
      input.matchedEntryIds.length,
      unmatchedCount,
      input.notes ?? null,
      userId
    );
    db.exec("COMMIT");

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      userRole,
      module: "payments",
      actionType: "Bank Reconciliation Saved",
      entityType: "bank_reconciliation",
      entityId: id,
      description: `Reconciled ${input.matchedEntryIds.length} bank entries (Diff: ₹${diff})`,
    });

    return { id, bookClosing, difference: diff, unmatchedCount };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function listBankReconciliations(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.*, c.account_name
       FROM bank_reconciliations r
       JOIN cash_bank_accounts c ON c.id = r.bank_account_id
       WHERE r.business_id = ?
       ORDER BY r.recon_date DESC, r.created_at DESC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function getTrialBalance(
  businessId: string,
  startDate?: string,
  endDate?: string
) {
  const db = getDb();
  initializeBusinessAccounting(db, businessId);
  const ledgers = db
    .prepare(
      `SELECT l.id, l.name, l.code, l.opening_balance, l.opening_type,
              g.name as group_name, g.primary_group, g.nature
       FROM account_ledgers l
       JOIN account_groups g ON g.id = l.group_id
       WHERE l.business_id = ? AND l.is_active = 1
       ORDER BY g.primary_group ASC, l.name ASC`
    )
    .all(businessId) as Array<{
    id: string;
    name: string;
    code: string;
    opening_balance: number;
    opening_type: AccountNature;
    group_name: string;
    primary_group: PrimaryGroup;
    nature: AccountNature;
  }>;

  let totalClosingDebitPaise = 0;
  let totalClosingCreditPaise = 0;

  const rows = ledgers.map((l) => {
    const where = ["e.business_id = ?", "e.ledger_id = ?", "v.status IN ('posted', 'reversed')"];
    const params: Array<string> = [businessId, l.id];
    if (startDate && endDate) {
      where.push("e.entry_date BETWEEN ? AND ?");
      params.push(startDate, endDate);
    }
    const sums = db
      .prepare(
        `SELECT COALESCE(SUM(e.debit_paise), 0) as dp,
                COALESCE(SUM(e.credit_paise), 0) as cp
         FROM accounting_entries e
         JOIN accounting_vouchers v ON v.id = e.voucher_id
         WHERE ${where.join(" AND ")}`
      )
      .get(...params) as { dp: number; cp: number };

    const bal = computeLedgerNetPaise(
      l.opening_balance,
      l.opening_type,
      sums.dp,
      sums.cp
    );

    const closingDebitPaise = bal.signedDebitPaise > 0 ? bal.signedDebitPaise : 0;
    const closingCreditPaise = bal.signedDebitPaise < 0 ? -bal.signedDebitPaise : 0;
    totalClosingDebitPaise += closingDebitPaise;
    totalClosingCreditPaise += closingCreditPaise;

    return {
      ledgerId: l.id,
      name: l.name,
      code: l.code,
      groupName: l.group_name,
      primaryGroup: l.primary_group,
      openingDebit: l.opening_type === "debit" ? l.opening_balance : 0,
      openingCredit: l.opening_type === "credit" ? l.opening_balance : 0,
      periodDebit: fromPaise(sums.dp),
      periodCredit: fromPaise(sums.cp),
      closingDebit: fromPaise(closingDebitPaise),
      closingCredit: fromPaise(closingCreditPaise),
    };
  });

  return {
    rows,
    totalClosingDebit: fromPaise(totalClosingDebitPaise),
    totalClosingCredit: fromPaise(totalClosingCreditPaise),
    isBalanced: totalClosingDebitPaise === totalClosingCreditPaise,
  };
}

export function getProfitAndLoss(
  businessId: string,
  startDate?: string,
  endDate?: string
) {
  const db = getDb();
  const tb = getTrialBalance(businessId, startDate, endDate);
  let revenuePaise = 0;
  let cogsPaise = 0;
  let operatingIncomePaise = 0;
  let operatingExpensePaise = 0;

  for (const r of tb.rows) {
    const netCredit = toPaise(r.closingCredit) - toPaise(r.closingDebit);
    if (r.primaryGroup === "income") {
      if (r.code === "SYS-SALES") revenuePaise += netCredit;
      else operatingIncomePaise += netCredit;
    } else if (r.primaryGroup === "expenses") {
      const netDebit = -netCredit;
      if (r.code === "SYS-COGS" || r.code === "SYS-PUR") cogsPaise += netDebit;
      else operatingExpensePaise += netDebit;
    }
  }

  const dateFilter = startDate && endDate ? "AND invoice_date BETWEEN ? AND ?" : "";
  const billDateFilter = startDate && endDate ? "AND bill_date BETWEEN ? AND ?" : "";
  const returnDateFilter = startDate && endDate ? "AND substr(created_at, 1, 10) BETWEEN ? AND ?" : "";
  const dateParams = startDate && endDate ? [startDate, endDate] : [];

  const salesMeta = db
    .prepare(
      `SELECT COALESCE(SUM(subtotal), 0) as gross_sales,
              COALESCE(SUM(discount_amount), 0) as sales_discounts
       FROM sales_invoices
       WHERE business_id = ? AND status IN ('confirmed', 'paid', 'partial', 'unpaid') ${dateFilter}`
    )
    .get(businessId, ...dateParams) as { gross_sales: number; sales_discounts: number };

  const salesRetRow = db
    .prepare(
      `SELECT COALESCE(SUM(refund_amount), 0) as total_returns
       FROM sales_returns
       WHERE business_id = ? ${returnDateFilter}`
    )
    .get(businessId, ...dateParams) as { total_returns: number };

  const purchaseMeta = db
    .prepare(
      `SELECT COALESCE(SUM(subtotal), 0) as gross_purchases,
              COALESCE(SUM(discount_amount), 0) as purchase_discounts
       FROM purchase_invoices
       WHERE business_id = ? AND status != 'cancelled' ${billDateFilter}`
    )
    .get(businessId, ...dateParams) as { gross_purchases: number; purchase_discounts: number };

  const purRetRow = db
    .prepare(
      `SELECT COALESCE(SUM(refund_amount), 0) as total_returns
       FROM purchase_returns
       WHERE business_id = ? ${returnDateFilter}`
    )
    .get(businessId, ...dateParams) as { total_returns: number };

  const closingInvRow = db
    .prepare(
      `SELECT COALESCE(SUM(stock_qty * COALESCE(cost_price, 0)), 0) as inv_val
       FROM products
       WHERE business_id = ? AND is_active = 1`
    )
    .get(businessId) as { inv_val: number };

  const missingCostRow = db
    .prepare(
      `SELECT COUNT(*) as missing_cost_count
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       LEFT JOIN products p ON p.id = si.product_id
       WHERE inv.business_id = ?
         AND inv.status IN ('confirmed', 'paid', 'partial', 'unpaid')
         ${dateFilter ? "AND inv.invoice_date BETWEEN ? AND ?" : ""}
         AND COALESCE(p.cost_price, 0) <= 0`
    )
    .get(businessId, ...dateParams) as { missing_cost_count: number };

  const grossProfitPaise = revenuePaise - cogsPaise;
  const operatingProfitPaise = grossProfitPaise + operatingIncomePaise - operatingExpensePaise;
  const netProfitPaise = operatingProfitPaise;

  return {
    revenue: fromPaise(revenuePaise),
    grossSales: fromPaise(toPaise(salesMeta.gross_sales)),
    salesReturns: fromPaise(toPaise(salesRetRow.total_returns)),
    salesDiscounts: fromPaise(toPaise(salesMeta.sales_discounts)),
    netSales: fromPaise(revenuePaise),
    grossPurchases: fromPaise(toPaise(purchaseMeta.gross_purchases)),
    purchaseReturns: fromPaise(toPaise(purRetRow.total_returns)),
    purchaseDiscounts: fromPaise(toPaise(purchaseMeta.purchase_discounts)),
    netPurchases: fromPaise(
      Math.max(
        0,
        toPaise(purchaseMeta.gross_purchases) -
          toPaise(purchaseMeta.purchase_discounts) -
          toPaise(purRetRow.total_returns)
      )
    ),
    openingInventory: 0,
    closingInventory: fromPaise(toPaise(closingInvRow.inv_val)),
    cogs: fromPaise(cogsPaise),
    grossProfit: fromPaise(grossProfitPaise),
    operatingIncome: fromPaise(operatingIncomePaise),
    operatingExpenses: fromPaise(operatingExpensePaise),
    operatingProfit: fromPaise(operatingProfitPaise),
    nonOperatingIncome: 0,
    nonOperatingExpenses: 0,
    netProfit: fromPaise(netProfitPaise),
    missingCostCount: Number(missingCostRow.missing_cost_count ?? 0),
    profitProvisional: Number(missingCostRow.missing_cost_count ?? 0) > 0,
    incomeLedgers: tb.rows.filter((r) => r.primaryGroup === "income"),
    expenseLedgers: tb.rows.filter((r) => r.primaryGroup === "expenses"),
  };
}

export function getBalanceSheet(businessId: string) {
  const tb = getTrialBalance(businessId);
  const pl = getProfitAndLoss(businessId);

  let assetsPaise = 0;
  let liabilitiesPaise = 0;
  let equityPaise = toPaise(pl.netProfit);

  for (const r of tb.rows) {
    const netDebit = toPaise(r.closingDebit) - toPaise(r.closingCredit);
    if (r.primaryGroup === "assets") assetsPaise += netDebit;
    else if (r.primaryGroup === "liabilities") liabilitiesPaise += -netDebit;
    else if (r.primaryGroup === "capital") equityPaise += -netDebit;
  }

  const totalLiabilitiesAndEquityPaise = liabilitiesPaise + equityPaise;

  return {
    totalAssets: fromPaise(assetsPaise),
    totalLiabilities: fromPaise(liabilitiesPaise),
    retainedEarnings: pl.netProfit,
    totalEquity: fromPaise(equityPaise),
    totalLiabilitiesAndEquity: fromPaise(totalLiabilitiesAndEquityPaise),
    isBalanced: assetsPaise === totalLiabilitiesAndEquityPaise,
    assets: tb.rows.filter((r) => r.primaryGroup === "assets"),
    liabilities: tb.rows.filter((r) => r.primaryGroup === "liabilities"),
    capital: tb.rows.filter((r) => r.primaryGroup === "capital"),
  };
}

export function getCashFlowStatement(
  businessId: string,
  startDate?: string,
  endDate?: string
) {
  const db = getDb();
  const cbAccounts = listCashBankAccounts(businessId);
  const cbLedgerIds = cbAccounts.map((a) => String(a.ledger_id));
  if (cbLedgerIds.length === 0) {
    return { operating: 0, investing: 0, financing: 0, netCashFlow: 0 };
  }

  const placeholders = cbLedgerIds.map(() => "?").join(",");
  const where = [
    "e.business_id = ?",
    `e.ledger_id IN (${placeholders})`,
    "v.status IN ('posted', 'reversed')",
    "v.voucher_type != 'contra'",
  ];
  const params: Array<string> = [businessId, ...cbLedgerIds];
  if (startDate && endDate) {
    where.push("e.entry_date BETWEEN ? AND ?");
    params.push(startDate, endDate);
  }

  const rows = db
    .prepare(
      `SELECT v.voucher_type, v.source_type, e.debit_paise, e.credit_paise
       FROM accounting_entries e
       JOIN accounting_vouchers v ON v.id = e.voucher_id
       WHERE ${where.join(" AND ")}`
    )
    .all(...params) as Array<{
    voucher_type: string;
    source_type: string | null;
    debit_paise: number;
    credit_paise: number;
  }>;

  let operatingPaise = 0;
  let investingPaise = 0;
  let financingPaise = 0;

  for (const r of rows) {
    const net = r.debit_paise - r.credit_paise;
    if (r.source_type === "investing") investingPaise += net;
    else if (r.source_type === "financing") financingPaise += net;
    else operatingPaise += net;
  }

  return {
    operating: fromPaise(operatingPaise),
    investing: fromPaise(investingPaise),
    financing: fromPaise(financingPaise),
    netCashFlow: fromPaise(operatingPaise + investingPaise + financingPaise),
  };
}

export function getAccountsDashboard(businessId: string) {
  const db = getDb();
  initializeBusinessAccounting(db, businessId);

  const cbAccounts = listCashBankAccounts(businessId);
  const totalCashBalance = cbAccounts
    .filter((a) => a.account_kind === "cash")
    .reduce((sum, a) => sum + Number(a.current_balance), 0);
  const totalBankBalance = cbAccounts
    .filter((a) => a.account_kind === "bank")
    .reduce((sum, a) => sum + Number(a.current_balance), 0);

  const rec = (
    db
      .prepare(
        "SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as r FROM customers WHERE business_id = ?"
      )
      .get(businessId) as { r: number }
  ).r;
  const pay = (
    db
      .prepare(
        "SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as p FROM suppliers WHERE business_id = ?"
      )
      .get(businessId) as { p: number }
  ).p;

  const pl = getProfitAndLoss(businessId);
  const bs = getBalanceSheet(businessId);
  const recentVouchers = listVouchers(businessId, { limit: 15 });

  return {
    kpis: {
      totalCashBalance: fromPaise(toPaise(totalCashBalance)),
      totalBankBalance: fromPaise(toPaise(totalBankBalance)),
      totalReceivables: fromPaise(toPaise(rec)),
      totalPayables: fromPaise(toPaise(pay)),
      totalIncome: fromPaise(toPaise(pl.revenue + pl.operatingIncome)),
      totalExpenses: fromPaise(toPaise(pl.cogs + pl.operatingExpenses)),
      netProfit: pl.netProfit,
      totalAssets: bs.totalAssets,
    },
    cashBankAccounts: cbAccounts,
    recentVouchers,
  };
}

function mapSourceCategory(sourceType: string | null): string {
  if (!sourceType) return "voucher";
  if (sourceType === "sales_invoice" || sourceType === "sales_invoice_cogs") return "sale";
  if (sourceType === "purchase_invoice") return "purchase";
  if (sourceType === "customer_payment") return "customer_payment";
  if (sourceType === "supplier_payment") return "supplier_payment";
  if (sourceType === "sales_return") return "sales_return";
  if (sourceType === "purchase_return") return "purchase_return";
  if (sourceType === "expense") return "expense";
  return "voucher";
}

export function getDayBook(
  businessId: string,
  filters?: {
    startDate?: string;
    endDate?: string;
    voucherType?: string;
    ledgerId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }
) {
  const db = getDb();
  initializeBusinessAccounting(db, businessId);

  const cbAccounts = listCashBankAccounts(businessId);
  const cbLedgerIds = cbAccounts.map((a) => String(a.ledger_id));
  const cbOpeningPaise = cbAccounts.reduce((acc, a) => acc + toPaise(Number(a.opening_balance || 0)), 0);

  let openingBeforePeriodPaise = cbOpeningPaise;
  if (filters?.startDate && cbLedgerIds.length > 0) {
    const ph = cbLedgerIds.map(() => "?").join(",");
    const preRow = db
      .prepare(
        `SELECT COALESCE(SUM(e.debit_paise - e.credit_paise), 0) as net_paise
         FROM accounting_entries e
         JOIN accounting_vouchers v ON v.id = e.voucher_id
         WHERE e.business_id = ?
           AND e.ledger_id IN (${ph})
           AND v.status IN ('posted', 'reversed')
           AND e.entry_date < ?`
      )
      .get(businessId, ...cbLedgerIds, filters.startDate) as { net_paise: number };
    openingBeforePeriodPaise += Number(preRow.net_paise || 0);
  }

  let periodCashNetPaise = 0;
  if (cbLedgerIds.length > 0) {
    const ph = cbLedgerIds.map(() => "?").join(",");
    const cashWhere = [
      "e.business_id = ?",
      `e.ledger_id IN (${ph})`,
      "v.status IN ('posted', 'reversed')",
    ];
    const cashParams: Array<string> = [businessId, ...cbLedgerIds];
    if (filters?.startDate && filters?.endDate) {
      cashWhere.push("e.entry_date BETWEEN ? AND ?");
      cashParams.push(filters.startDate, filters.endDate);
    } else if (filters?.startDate) {
      cashWhere.push("e.entry_date >= ?");
      cashParams.push(filters.startDate);
    } else if (filters?.endDate) {
      cashWhere.push("e.entry_date <= ?");
      cashParams.push(filters.endDate);
    }
    const periodRow = db
      .prepare(
        `SELECT COALESCE(SUM(e.debit_paise - e.credit_paise), 0) as net_paise
         FROM accounting_entries e
         JOIN accounting_vouchers v ON v.id = e.voucher_id
         WHERE ${cashWhere.join(" AND ")}`
      )
      .get(...cashParams) as { net_paise: number };
    periodCashNetPaise = Number(periodRow.net_paise || 0);
  }

  const where = ["v.business_id = ?", "v.status IN ('posted', 'reversed')"];
  const params: Array<string | number> = [businessId];

  if (filters?.startDate && filters?.endDate) {
    where.push("v.voucher_date BETWEEN ? AND ?");
    params.push(filters.startDate, filters.endDate);
  } else if (filters?.startDate) {
    where.push("v.voucher_date >= ?");
    params.push(filters.startDate);
  } else if (filters?.endDate) {
    where.push("v.voucher_date <= ?");
    params.push(filters.endDate);
  }

  if (filters?.voucherType && filters.voucherType !== "all") {
    where.push("v.voucher_type = ?");
    params.push(filters.voucherType);
  }

  if (filters?.ledgerId && filters.ledgerId !== "all") {
    where.push(
      "EXISTS (SELECT 1 FROM accounting_entries e2 WHERE e2.voucher_id = v.id AND e2.ledger_id = ?)"
    );
    params.push(filters.ledgerId);
  }

  if (filters?.search?.trim()) {
    const q = `%${filters.search.trim()}%`;
    where.push(
      "(v.voucher_no LIKE ? OR COALESCE(v.narration, '') LIKE ? OR COALESCE(v.reference_no, '') LIKE ? OR EXISTS (SELECT 1 FROM accounting_entries e3 JOIN account_ledgers l3 ON l3.id = e3.ledger_id WHERE e3.voucher_id = v.id AND l3.name LIKE ?))"
    );
    params.push(q, q, q, q);
  }

  const allVouchers = db
    .prepare(
      `SELECT v.id, v.voucher_no, v.voucher_type, v.voucher_date, v.total_amount,
              v.narration, v.reference_no, v.source_type, v.source_id, v.status,
              v.created_by_name, v.created_at
       FROM accounting_vouchers v
       WHERE ${where.join(" AND ")}
       ORDER BY v.voucher_date ASC, v.created_at ASC`
    )
    .all(...params) as Array<{
    id: string;
    voucher_no: string;
    voucher_type: string;
    voucher_date: string;
    total_amount: number;
    narration: string | null;
    reference_no: string | null;
    source_type: string | null;
    source_id: string | null;
    status: string;
    created_by_name: string | null;
    created_at: string;
  }>;

  const voucherIds = allVouchers.map((v) => v.id);
  const entriesByVoucher = new Map<
    string,
    Array<{
      id: string;
      ledgerId: string;
      ledgerName: string;
      ledgerCode: string;
      debit: number;
      credit: number;
      debitPaise: number;
      creditPaise: number;
      narration: string | null;
    }>
  >();

  if (voucherIds.length > 0) {
    const ph = voucherIds.map(() => "?").join(",");
    const entryRows = db
      .prepare(
        `SELECT e.id, e.voucher_id, e.ledger_id, l.name as ledger_name, l.code as ledger_code,
                e.debit_paise, e.credit_paise, e.narration
         FROM accounting_entries e
         JOIN account_ledgers l ON l.id = e.ledger_id
         WHERE e.business_id = ? AND e.voucher_id IN (${ph})
         ORDER BY e.debit_paise DESC, l.name ASC`
      )
      .all(businessId, ...voucherIds) as Array<{
      id: string;
      voucher_id: string;
      ledger_id: string;
      ledger_name: string;
      ledger_code: string;
      debit_paise: number;
      credit_paise: number;
      narration: string | null;
    }>;

    for (const e of entryRows) {
      const list = entriesByVoucher.get(e.voucher_id) || [];
      list.push({
        id: e.id,
        ledgerId: e.ledger_id,
        ledgerName: e.ledger_name,
        ledgerCode: e.ledger_code,
        debit: fromPaise(e.debit_paise),
        credit: fromPaise(e.credit_paise),
        debitPaise: e.debit_paise,
        creditPaise: e.credit_paise,
        narration: e.narration,
      });
      entriesByVoucher.set(e.voucher_id, list);
    }
  }

  let totalDebitPaise = 0;
  let totalCreditPaise = 0;
  const dailyMap = new Map<string, { debitPaise: number; creditPaise: number; count: number }>();

  const enrichedVouchers = allVouchers.map((v) => {
    const entries = entriesByVoucher.get(v.id) || [];
    const vDebitPaise = entries.reduce((acc, e) => acc + e.debitPaise, 0);
    const vCreditPaise = entries.reduce((acc, e) => acc + e.creditPaise, 0);
    totalDebitPaise += vDebitPaise;
    totalCreditPaise += vCreditPaise;

    const dayAgg = dailyMap.get(v.voucher_date) || { debitPaise: 0, creditPaise: 0, count: 0 };
    dayAgg.debitPaise += vDebitPaise;
    dayAgg.creditPaise += vCreditPaise;
    dayAgg.count += 1;
    dailyMap.set(v.voucher_date, dayAgg);

    const debitSummary = entries
      .filter((e) => e.debitPaise > 0)
      .map((e) => e.ledgerName)
      .join(", ");
    const creditSummary = entries
      .filter((e) => e.creditPaise > 0)
      .map((e) => e.ledgerName)
      .join(", ");

    return {
      id: v.id,
      voucherNo: v.voucher_no,
      voucherType: v.voucher_type,
      voucherDate: v.voucher_date,
      totalAmount: Number(v.total_amount || fromPaise(vDebitPaise)),
      totalDebit: fromPaise(vDebitPaise),
      totalCredit: fromPaise(vCreditPaise),
      isBalanced: vDebitPaise === vCreditPaise,
      narration: v.narration || `${debitSummary} → ${creditSummary}`,
      referenceNo: v.reference_no,
      sourceType: v.source_type,
      sourceId: v.source_id,
      sourceCategory: mapSourceCategory(v.source_type),
      targetDetailId: v.source_id || v.id,
      status: v.status,
      createdByName: v.created_by_name,
      createdAt: v.created_at,
      debitLedgersSummary: debitSummary,
      creditLedgersSummary: creditSummary,
      entries: entries.map((e) => ({
        id: e.id,
        ledgerId: e.ledgerId,
        ledgerName: e.ledgerName,
        ledgerCode: e.ledgerCode,
        debit: e.debit,
        credit: e.credit,
        narration: e.narration,
      })),
    };
  });

  const page = Math.max(1, Number(filters?.page || 1));
  const pageSize = Math.min(200, Math.max(10, Number(filters?.pageSize || 50)));
  const totalCount = enrichedVouchers.length;
  const pagedVouchers = enrichedVouchers.slice((page - 1) * pageSize, page * pageSize);

  const dailyTotals = Array.from(dailyMap.entries()).map(([date, agg]) => ({
    date,
    totalDebit: fromPaise(agg.debitPaise),
    totalCredit: fromPaise(agg.creditPaise),
    voucherCount: agg.count,
  }));

  return {
    openingBalance: fromPaise(openingBeforePeriodPaise),
    closingBalance: fromPaise(openingBeforePeriodPaise + periodCashNetPaise),
    totalDebit: fromPaise(totalDebitPaise),
    totalCredit: fromPaise(totalCreditPaise),
    isBalanced: totalDebitPaise === totalCreditPaise,
    dailyTotals,
    vouchers: pagedVouchers,
    totalCount,
    page,
    pageSize,
  };
}
