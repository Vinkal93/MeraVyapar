import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { initializeBusinessAccounting } from "../src/lib/accounting-engine";
import {
  createCashBankAccount,
  getAccountsDashboard,
  getBalanceSheet,
  getProfitAndLoss,
  getTrialBalance,
} from "../src/lib/accounting-service";
import { getDashboardSummary } from "../src/lib/dashboard-service";
import { createProduct } from "../src/lib/inventory-service";
import { createPurchase } from "../src/lib/purchase-service";
import { createSalesInvoice } from "../src/lib/sales-service";
import { createSupplier } from "../src/lib/supplier-service";
import {
  deleteTransactionEverywhere,
  listAllTransactions,
} from "../src/lib/transactions-service";

describe("Mera Vyapar Full-Stack Accounting, Inventory, Banking & Transactions Integration", () => {
  const db = getDb();
  const suffix = crypto.randomUUID().slice(0, 8);
  const bizId = `biz_mvp_${suffix}`;
  const userId = `usr_mvp_${suffix}`;
  const userName = "MVP Integration Tester";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, userName, `mvp.${suffix}@test.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, gst_enabled) VALUES (?, ?, 0)"
    ).run(bizId, `MVP Integrated Biz ${suffix}`);
    db.prepare(
      "INSERT INTO business_members (id, business_id, user_id, role, is_active) VALUES (?, ?, ?, 'owner', 1)"
    ).run(`mem_${suffix}`, bizId, userId);
    initializeBusinessAccounting(db, bizId);
  });

  after(() => {
    const tables = [
      "accounting_entries",
      "accounting_vouchers",
      "cash_bank_accounts",
      "account_ledgers",
      "account_groups",
      "income_expense_categories",
      "sales_items",
      "sales_invoices",
      "invoice_payments",
      "purchase_items",
      "purchase_invoices",
      "purchase_payments",
      "stock_movements",
      "stock_alerts",
      "products",
      "supplier_ledger",
      "suppliers",
      "activities",
      "audit_logs",
      "business_members",
    ];
    for (const tbl of tables) {
      db.prepare(`DELETE FROM ${tbl} WHERE business_id = ?`).run(bizId);
    }
    db.prepare("DELETE FROM businesses WHERE id = ?").run(bizId);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("executes full Bank + Opening Stock + Bank Purchase + Cash Sale + Unified Transaction Delete with balanced Trial Balance", () => {
    // 1. Add Bank Account with ₹1,00,000 opening balance
    const bank = createCashBankAccount(bizId, userId, userName, "owner", {
      accountKind: "bank",
      accountName: "HDFC Current Account",
      bankName: "HDFC Bank",
      openingBalance: 100000,
    });

    let accDash = getAccountsDashboard(bizId);
    assert.equal(accDash.kpis.totalBankBalance, 100000);
    assert.equal(accDash.kpis.totalCashBalance, 0);

    // 2. Add Product with Opening Stock: 10 units @ ₹500 = ₹5,000
    const prod = createProduct(bizId, userId, userName, {
      name: `Steel Widget ${suffix}`,
      sku: `SW-${suffix}`,
      unit: "pcs",
      costPrice: 500,
      salePrice: 800,
      openingStock: 10,
      lowStockThreshold: 2,
      gstRate: 0,
    });

    let tb = getTrialBalance(bizId);
    assert.equal(
      tb.rows.reduce((s, r) => s + r.periodDebit, 0),
      tb.rows.reduce((s, r) => s + r.periodCredit, 0)
    );
    const invRow1 = tb.rows.find((r) => r.code === "SYS-INV");
    assert.ok(invRow1);
    assert.equal(invRow1.closingDebit, 5000);

    const dash1 = getDashboardSummary(bizId, "thisMonth");
    assert.equal(dash1.totalStockValue, 5000);

    // 3. Create Supplier & Bank Purchase: 10 units @ ₹500 = ₹5,000 paid via Bank
    const sup = createSupplier(bizId, userId, userName, {
      name: `Apex Metals ${suffix}`,
      phone: "9876543210",
    });

    const pur = createPurchase(bizId, userId, userName, {
      supplierId: sup.id,
      items: [
        {
          productId: prod.id,
          name: prod.name,
          quantity: 10,
          unitRate: 500,
          gstRate: 0,
        },
      ],
      paymentMethod: "bank_transfer",
      paymentAccountId: bank.id,
      amountPaid: 5000,
    });

    const prodAfterPur = db
      .prepare("SELECT stock_qty FROM products WHERE id = ?")
      .get(prod.id) as { stock_qty: number };
    assert.equal(prodAfterPur.stock_qty, 20);

    accDash = getAccountsDashboard(bizId);
    assert.equal(accDash.kpis.totalBankBalance, 95000);

    tb = getTrialBalance(bizId);
    assert.equal(
      tb.rows.reduce((s, r) => s + r.periodDebit, 0),
      tb.rows.reduce((s, r) => s + r.periodCredit, 0)
    );
    assert.equal(tb.rows.find((r) => r.code === "SYS-INV")?.closingDebit, 10000);

    // 4. Create Cash Sale: 5 units @ ₹800 = ₹4,000
    const sale = createSalesInvoice(
      bizId,
      userId,
      userName,
      {
        items: [
          {
            productId: prod.id,
            name: prod.name,
            quantity: 5,
            unitPrice: 800,
            gstRate: 0,
          },
        ],
        paymentMethod: "cash",
        amountReceived: 4000,
      },
      { canDiscount: true, canPriceOverride: true }
    );
    assert.equal(sale.totalAmount, 4000);

    const prodAfterSale = db
      .prepare("SELECT stock_qty FROM products WHERE id = ?")
      .get(prod.id) as { stock_qty: number };
    assert.equal(prodAfterSale.stock_qty, 15);

    accDash = getAccountsDashboard(bizId);
    assert.equal(accDash.kpis.totalCashBalance, 4000);
    assert.equal(accDash.kpis.totalBankBalance, 95000);

    const pl = getProfitAndLoss(bizId);
    assert.equal(pl.revenue, 4000);
    assert.equal(pl.cogs, 2500);
    assert.equal(pl.netProfit, 1500);

    const bs = getBalanceSheet(bizId);
    assert.equal(bs.totalAssets, 106500);

    const dash2 = getDashboardSummary(bizId, "thisMonth");
    assert.equal(dash2.totalSales, 4000);
    assert.equal(dash2.netProfit, 1500);
    assert.equal(dash2.totalStockValue, 7500);

    // 5. Verify Unified Transactions lists both Sale & Purchase, then delete Purchase
    const txList = listAllTransactions(bizId);
    assert.ok(txList.some((t) => t.id === pur.purchaseId && t.category === "purchase"));
    assert.ok(txList.some((t) => t.id === sale.invoiceId && t.category === "sale"));

    deleteTransactionEverywhere(bizId, userId, userName, "owner", {
      id: pur.purchaseId,
      category: "purchase",
      reason: "Test cascade reversal",
    });

    const prodAfterDel = db
      .prepare("SELECT stock_qty FROM products WHERE id = ?")
      .get(prod.id) as { stock_qty: number };
    assert.equal(prodAfterDel.stock_qty, 5);

    accDash = getAccountsDashboard(bizId);
    assert.equal(accDash.kpis.totalBankBalance, 100000);
    assert.equal(accDash.kpis.totalCashBalance, 4000);

    tb = getTrialBalance(bizId);
    assert.equal(
      tb.rows.reduce((s, r) => s + r.periodDebit, 0),
      tb.rows.reduce((s, r) => s + r.periodCredit, 0)
    );
  });
});
