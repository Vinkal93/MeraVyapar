import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { hasPermission } from "../src/lib/permissions";
import {
  getSystemLedgerId,
  initializeBusinessAccounting,
} from "../src/lib/accounting-engine";
import {
  createAccountGroup,
  createCashBankAccount,
  createCostCentre,
  createLedger,
  createManualVoucher,
  getAccountsDashboard,
  getBalanceSheet,
  getCashFlowStatement,
  getLedgerStatement,
  getProfitAndLoss,
  getTrialBalance,
  listAccountGroups,
  listCashBankAccounts,
  listLedgers,
  reconcileBankEntries,
  recordExpense,
  recordIncome,
  reversePostedVoucher,
  updateAccountGroup,
} from "../src/lib/accounting-service";

describe("Mera Vyapar Accounts & Double-Entry Finance Module", () => {
  const db = getDb();
  const bizA = `biz_acc_a_${crypto.randomUUID()}`;
  const bizB = `biz_acc_b_${crypto.randomUUID()}`;
  const userId = `usr_acc_${crypto.randomUUID()}`;

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Accounts Owner", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizA, "Accounts Test Co");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizB, "Isolated Tenant Co");
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Initializes clean multi-tenant defaults idempotently with zero fake balances", () => {
    initializeBusinessAccounting(db, bizA);
    initializeBusinessAccounting(db, bizA); // Retry must not duplicate

    const groups = listAccountGroups(bizA);
    assert.ok(groups.length >= 30);

    const dash = getAccountsDashboard(bizA);
    assert.equal(dash.kpis.totalCashBalance, 0);
    assert.equal(dash.kpis.totalBankBalance, 0);
    assert.equal(dash.kpis.netProfit, 0);
    assert.equal(dash.recentVouchers.length, 0);
  });

  it("Manages Account Groups, prevents circular hierarchy, and protects groups with active ledgers", () => {
    const groups = listAccountGroups(bizA);
    const parent = groups.find((g) => g.code === "IEXP");
    assert.ok(parent);

    const g1 = createAccountGroup(bizA, userId, "Accounts Owner", "owner", {
      name: "Digital Marketing",
      code: "EXP-DM",
      parentId: String(parent.id),
      primaryGroup: "expenses",
      nature: "debit",
    });

    const g2 = createAccountGroup(bizA, userId, "Accounts Owner", "owner", {
      name: "Social Ads",
      code: "EXP-SA",
      parentId: g1.id,
      primaryGroup: "expenses",
      nature: "debit",
    });

    assert.throws(
      () =>
        updateAccountGroup(bizA, userId, "Accounts Owner", "owner", g1.id, {
          parentId: g2.id,
        }),
      /Circular account group/
    );

    createLedger(bizA, userId, "Accounts Owner", "owner", {
      name: "Meta Ads Payable",
      code: "META-ADS",
      groupId: g2.id,
    });

    assert.throws(
      () =>
        updateAccountGroup(bizA, userId, "Accounts Owner", "owner", g2.id, {
          isActive: false,
        }),
      /has active ledgers/
    );
  });

  it("Posts balanced double-entry vouchers, rejects unbalanced ones, isolates drafts, and reverses cleanly", () => {
    const cashId = getSystemLedgerId(db, bizA, "cash_in_hand");
    const capId = getSystemLedgerId(db, bizA, "owners_capital");

    assert.throws(
      () =>
        createManualVoucher(bizA, userId, "Accounts Owner", "owner", {
          voucherType: "journal",
          voucherDate: "2026-12-01",
          lines: [
            { ledgerId: cashId, debit: 5000 },
            { ledgerId: capId, credit: 4000 },
          ],
        }),
      /unbalanced/
    );

    // Draft does not affect posted balance
    createManualVoucher(bizA, userId, "Accounts Owner", "owner", {
      voucherType: "receipt",
      voucherDate: "2026-12-01",
      status: "draft",
      lines: [
        { ledgerId: cashId, debit: 9999 },
        { ledgerId: capId, credit: 9999 },
      ],
    });
    assert.equal(getAccountsDashboard(bizA).kpis.totalCashBalance, 0);

    // Posted capital infusion ₹50,000
    const capVoucher = createManualVoucher(bizA, userId, "Accounts Owner", "owner", {
      voucherType: "receipt",
      voucherDate: "2026-12-01",
      narration: "Initial owner capital",
      idempotencyKey: "cap-infuse-1",
      lines: [
        { ledgerId: cashId, debit: 50000 },
        { ledgerId: capId, credit: 50000 },
      ],
    });
    assert.equal(getAccountsDashboard(bizA).kpis.totalCashBalance, 50000);

    // Bank account + Contra transfer ₹20,000 cash -> bank
    const bank = createCashBankAccount(bizA, userId, "Accounts Owner", "owner", {
      accountKind: "bank",
      accountName: "SBI Current",
      bankName: "State Bank of India",
      accountNumber: "1234567890",
      ifsc: "SBIN0001234",
    });

    createManualVoucher(bizA, userId, "Accounts Owner", "owner", {
      voucherType: "contra",
      voucherDate: "2026-12-01",
      narration: "Cash deposited to SBI",
      lines: [
        { ledgerId: bank.ledgerId, debit: 20000 },
        { ledgerId: cashId, credit: 20000 },
      ],
    });

    const accounts = listCashBankAccounts(bizA);
    const sbi = accounts.find((a) => a.id === bank.id);
    assert.equal(sbi?.account_number_masked, "••••••7890");
    assert.equal(getAccountsDashboard(bizA).kpis.totalCashBalance, 30000);
    assert.equal(getAccountsDashboard(bizA).kpis.totalBankBalance, 20000);

    // Income ₹10,000 & Expense ₹5,000
    recordIncome(bizA, userId, "Accounts Owner", "owner", {
      incomeDate: "2026-12-01",
      category: "Service Income",
      receiveLedgerId: bank.ledgerId,
      amount: 10000,
      description: "Consulting fee",
    });

    const cc = createCostCentre(bizA, userId, "Accounts Owner", "owner", {
      name: "Main Store",
      code: "CC-STORE",
    });
    recordExpense(bizA, userId, "Accounts Owner", "owner", {
      expenseDate: "2026-12-01",
      category: "Rent",
      paymentLedgerId: cashId,
      amount: 5000,
      description: "December shop rent",
      costCentreId: cc.id,
    });

    // Trial Balance, P&L, Balance Sheet, Cash Flow Reconciliation
    const tb = getTrialBalance(bizA);
    assert.equal(tb.isBalanced, true);
    assert.equal(tb.totalClosingDebit, tb.totalClosingCredit);

    const pl = getProfitAndLoss(bizA);
    assert.equal(pl.operatingIncome, 10000);
    assert.equal(pl.operatingExpenses, 5000);
    assert.equal(pl.netProfit, 5000);

    const bs = getBalanceSheet(bizA);
    assert.equal(bs.isBalanced, true);
    assert.equal(bs.totalAssets, 55000); // Cash 25,000 + Bank 30,000
    assert.equal(bs.totalLiabilitiesAndEquity, 55000); // Capital 50,000 + Retained 5,000

    const cf = getCashFlowStatement(bizA);
    assert.equal(cf.netCashFlow, 55000);

    // Ledger statement & Bank Reconciliation
    const bankSt = getLedgerStatement(bizA, bank.ledgerId);
    assert.equal(bankSt.entries.length, 2);
    const recon = reconcileBankEntries(bizA, userId, "Accounts Owner", "owner", {
      bankAccountId: bank.id,
      reconDate: "2026-12-01",
      statementOpening: 0,
      statementClosing: 30000,
      matchedEntryIds: bankSt.entries.map((e) => String(e.id)),
    });
    assert.equal(recon.difference, 0);
    assert.equal(recon.unmatchedCount, 0);

    // Reversal test
    const revTest = createManualVoucher(bizA, userId, "Accounts Owner", "owner", {
      voucherType: "payment",
      voucherDate: "2026-12-01",
      narration: "Mistaken entry",
      lines: [
        { ledgerId: getSystemLedgerId(db, bizA, "indirect_expense"), debit: 1000 },
        { ledgerId: cashId, credit: 1000 },
      ],
    });
    reversePostedVoucher(bizA, userId, "Accounts Owner", "owner", revTest.id, "Entered by mistake");
    assert.equal(getProfitAndLoss(bizA).netProfit, 5000);
    assert.ok(capVoucher.voucher_no.startsWith("RCT-"));
  });

  it("Enforces strict tenant isolation and RBAC permissions", () => {
    initializeBusinessAccounting(db, bizB);
    assert.equal(getAccountsDashboard(bizB).kpis.totalAssets, 0);
    assert.equal(listLedgers(bizB).some((l) => l.code === "META-ADS"), false);

    assert.equal(hasPermission("owner", "accounts:reverse_voucher"), true);
    assert.equal(hasPermission("manager", "accounts:create_voucher"), true);
    assert.equal(hasPermission("manager", "accounts:reverse_voucher"), false);
    assert.equal(hasPermission("cashier", "accounts:view"), false);
  });
});
