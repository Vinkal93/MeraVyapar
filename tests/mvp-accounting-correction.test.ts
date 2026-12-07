import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import {
  getSystemLedgerId,
  initializeBusinessAccounting,
} from "../src/lib/accounting-engine";
import {
  createCashBankAccount,
  createManualVoucher,
  getBalanceSheet,
  getProfitAndLoss,
  listCashBankAccounts,
  recordExpense,
} from "../src/lib/accounting-service";
import {
  getDashboardSummary,
  getKpiDrilldown,
} from "../src/lib/dashboard-service";
import {
  createProduct,
  getInventorySummary,
  getProductById,
} from "../src/lib/inventory-service";
import { createPurchase } from "../src/lib/purchase-service";
import {
  createSalesInvoice,
  processSalesReturn,
  recordInvoicePayment,
} from "../src/lib/sales-service";

describe("Mera Vyapar — Complete Accounting Logic Correction & Working MVP (Tests 1-10)", () => {
  const db = getDb();
  const bizId = `biz_mvp_${crypto.randomUUID()}`;
  const userId = `usr_mvp_${crypto.randomUUID()}`;
  const today = new Date().toISOString().slice(0, 10);

  let cementId = "";
  let supplierId = "";
  let customerId = "";
  let cementSaleInvoiceId = "";
  let cementSaleItemId = "";
  let creditSaleInvoiceId = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Shopkeeper Owner", `${userId}@example.in`, "hash");

    db.prepare(
      "INSERT INTO businesses (id, name, plan, gst_enabled, round_off_enabled) VALUES (?, ?, 'free', 0, 0)"
    ).run(bizId, "Shree Ganesh Traders");

    initializeBusinessAccounting(db, bizId);

    createCashBankAccount(bizId, userId, "Shopkeeper Owner", "owner", {
      accountKind: "bank",
      accountName: "HDFC Current Account",
      openingBalance: 0,
    });

    // Seed initial Cash in Hand (₹50,000 Capital) so cash payments/transfers work cleanly
    const cashAcc = listCashBankAccounts(bizId).find(
      (a) => a.account_kind === "cash"
    );
    assert.ok(cashAcc, "Default cash account must exist");
    createManualVoucher(bizId, userId, "Shopkeeper Owner", "owner", {
      voucherType: "receipt",
      voucherDate: today,
      lines: [
        { ledgerId: String(cashAcc.ledger_id), debit: 50000, narration: "Initial Capital Cash" },
        { ledgerId: getSystemLedgerId(db, bizId, "owners_capital"), credit: 50000, narration: "Owner Capital" },
      ],
      narration: "Initial business capital",
    });

    supplierId = `sup_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO suppliers (id, business_id, name, phone, balance) VALUES (?, ?, ?, ?, 0)"
    ).run(supplierId, bizId, "Ultratech Depot", "9876543210");

    customerId = `cust_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO customers (id, business_id, name, phone, balance) VALUES (?, ?, ?, ?, 0)"
    ).run(customerId, bizId, "Ramesh Contractor", "9988776655");

    const cement = createProduct(bizId, userId, "Shopkeeper Owner", {
      name: "Cement Bag 50kg",
      sku: "CEM-50",
      unit: "bag",
      salePrice: 340,
      costPrice: 0,
      openingStock: 0,
      gstRate: 0,
      lowStockThreshold: 10,
    });
    cementId = cement.id;
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id = ?").run(bizId);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Test 1: Purchase 100 cement bags @ ₹300 -> Stock cost ₹30,000, Expected sales ₹34,000, Expected gross profit ₹4,000", () => {
    createPurchase(bizId, userId, "Shopkeeper Owner", {
      supplierId,
      billDate: today,
      amountPaid: 30000,
      paymentMethod: "cash",
      items: [
        {
          productId: cementId,
          name: "Cement Bag 50kg",
          unit: "bag",
          quantity: 100,
          unitRate: 300,
          gstRate: 0,
        },
      ],
    });

    const invSummary = getInventorySummary(bizId, true);
    assert.equal(invSummary.totalAvailableQty, 100);
    assert.equal(invSummary.totalStockInvestment, 30000);
    assert.equal(invSummary.currentStockCostValue, 30000);
    assert.equal(invSummary.expectedSalesValue, 34000);
    assert.equal(invSummary.expectedGrossProfit, 4000);

    const detail = getProductById(bizId, cementId, true);
    assert.ok(detail);
    assert.equal(detail.financialSummary.averagePurchaseCost, 300);
    assert.equal(detail.financialSummary.currentStockInvestment, 30000);
    assert.equal(detail.financialSummary.expectedSalesValue, 34000);
    assert.equal(detail.financialSummary.expectedProfit, 4000);
  });

  it("Test 2: Sell 20 bags @ ₹340 -> Revenue ₹6,800, COGS ₹6,000, Gross profit ₹800, Remaining stock cost ₹24,000", () => {
    const sale = createSalesInvoice(
      bizId,
      userId,
      "Shopkeeper Owner",
      {
        customerId,
        invoiceDate: today,
        amountReceived: 6800,
        paymentMethod: "cash",
        items: [
          {
            productId: cementId,
            name: "Cement Bag 50kg",
            unit: "bag",
            quantity: 20,
            unitPrice: 340,
            gstRate: 0,
          },
        ],
      },
      { canDiscount: true, canPriceOverride: true }
    );
    cementSaleInvoiceId = sale.invoiceId;
    const itemRow = db
      .prepare("SELECT id FROM sales_items WHERE invoice_id = ? LIMIT 1")
      .get(cementSaleInvoiceId) as { id: string };
    cementSaleItemId = itemRow.id;

    const pl = getProfitAndLoss(bizId, today, today);
    assert.equal(pl.netSales, 6800);
    assert.equal(pl.cogs, 6000);
    assert.equal(pl.grossProfit, 800);

    const invSummary = getInventorySummary(bizId, true);
    assert.equal(invSummary.totalAvailableQty, 80);
    assert.equal(invSummary.currentStockCostValue, 24000);
    assert.equal(invSummary.expectedSalesValue, 27200);
    assert.equal(invSummary.expectedGrossProfit, 3200);
  });

  it("Test 3: Purchase ₹18,900, Pay ₹1,000 -> Supplier payable ₹17,900", () => {
    const miscProd = createProduct(bizId, userId, "Shopkeeper Owner", {
      name: "Steel Rod",
      sku: "STL-01",
      unit: "kg",
      salePrice: 75,
      costPrice: 0,
      openingStock: 0,
      gstRate: 0,
    });

    createPurchase(bizId, userId, "Shopkeeper Owner", {
      supplierId,
      billDate: today,
      amountPaid: 1000,
      paymentMethod: "cash",
      items: [
        {
          productId: miscProd.id,
          name: "Steel Rod",
          unit: "kg",
          quantity: 300,
          unitRate: 63,
          gstRate: 0,
        },
      ],
    });

    const dash = getDashboardSummary(bizId, "today");
    assert.equal(dash.accountsPayable, 17900);

    const apDrill = getKpiDrilldown(bizId, "accountsPayable", "today");
    assert.equal(apDrill.value, 17900);
    assert.equal(apDrill.sourceTransactions.length, 1);
    assert.match(apDrill.sourceTransactions[0].meta || "", /18,900/);
    assert.match(apDrill.sourceTransactions[0].meta || "", /1,000/);
    assert.match(apDrill.sourceTransactions[0].meta || "", /17,900/);
  });

  it("Test 4 & Test 5: Credit sale ₹10,000 -> Receivable ₹10,000; Receive ₹4,000 -> Remaining ₹6,000", () => {
    const serviceProd = createProduct(bizId, userId, "Shopkeeper Owner", {
      name: "Sand Truckload",
      sku: "SND-01",
      unit: "load",
      salePrice: 10000,
      costPrice: 8000,
      openingStock: 2,
      gstRate: 0,
    });

    const sale = createSalesInvoice(
      bizId,
      userId,
      "Shopkeeper Owner",
      {
        customerId,
        invoiceDate: today,
        amountReceived: 0,
        items: [
          {
            productId: serviceProd.id,
            name: "Sand Truckload",
            unit: "load",
            quantity: 1,
            unitPrice: 10000,
            gstRate: 0,
          },
        ],
      },
      { canDiscount: true, canPriceOverride: true }
    );
    creditSaleInvoiceId = sale.invoiceId;

    let dash = getDashboardSummary(bizId, "today");
    assert.equal(dash.accountsReceivable, 10000);

    recordInvoicePayment(bizId, userId, "Shopkeeper Owner", creditSaleInvoiceId, {
      amount: 4000,
      paymentMethod: "cash",
    });

    dash = getDashboardSummary(bizId, "today");
    assert.equal(dash.accountsReceivable, 6000);
  });

  it("Test 6: Operating expense ₹500 -> Net profit decreases by ₹500", () => {
    const plBefore = getProfitAndLoss(bizId, today, today);
    const cashAcc = listCashBankAccounts(bizId).find((a) => a.account_kind === "cash");
    assert.ok(cashAcc);

    recordExpense(bizId, userId, "Shopkeeper Owner", "owner", {
      category: "Electricity",
      amount: 500,
      expenseDate: today,
      paymentLedgerId: String(cashAcc.ledger_id),
      description: "Shop electricity bill",
    });

    const plAfter = getProfitAndLoss(bizId, today, today);
    assert.equal(plAfter.operatingExpenses - plBefore.operatingExpenses, 500);
    assert.equal(plBefore.netProfit - plAfter.netProfit, 500);
  });

  it("Test 7: Cash to Bank transfer ₹5,000 -> Total business assets unchanged", () => {
    const bsBefore = getBalanceSheet(bizId);
    const accounts = listCashBankAccounts(bizId);
    const cashAcc = accounts.find((a) => a.account_kind === "cash");
    const bankAcc = accounts.find((a) => a.account_kind === "bank");
    assert.ok(cashAcc && bankAcc);

    createManualVoucher(bizId, userId, "Shopkeeper Owner", "owner", {
      voucherType: "contra",
      voucherDate: today,
      lines: [
        { ledgerId: String(bankAcc.ledger_id), debit: 5000, narration: "Cash deposited to bank" },
        { ledgerId: String(cashAcc.ledger_id), credit: 5000, narration: "Cash withdrawn for bank deposit" },
      ],
      narration: "Cash to Bank transfer",
    });

    const bsAfter = getBalanceSheet(bizId);
    assert.equal(bsAfter.totalAssets, bsBefore.totalAssets);
    assert.equal(bsAfter.isBalanced, true);
  });

  it("Test 8: Balance Sheet equation Assets = Liabilities + Equity holds", () => {
    const bs = getBalanceSheet(bizId);
    assert.equal(bs.isBalanced, true);
    assert.equal(
      Math.round(bs.totalAssets * 100),
      Math.round(bs.totalLiabilitiesAndEquity * 100)
    );
  });

  it("Test 9: Multiple purchase rates -> Weighted Average Costing accuracy", () => {
    const paint = createProduct(bizId, userId, "Shopkeeper Owner", {
      name: "Wall Paint 20L",
      sku: "PNT-20",
      unit: "bucket",
      salePrice: 400,
      costPrice: 0,
      openingStock: 0,
      gstRate: 0,
    });

    // Purchase 1: 100 buckets @ ₹300
    createPurchase(bizId, userId, "Shopkeeper Owner", {
      supplierId,
      billDate: today,
      amountPaid: 0,
      items: [{ productId: paint.id, name: "Wall Paint 20L", unit: "bucket", quantity: 100, unitRate: 300, gstRate: 0 }],
    });
    // Purchase 2: 100 buckets @ ₹320 -> Weighted Avg = (30000 + 32000) / 200 = ₹310
    createPurchase(bizId, userId, "Shopkeeper Owner", {
      supplierId,
      billDate: today,
      amountPaid: 0,
      items: [{ productId: paint.id, name: "Wall Paint 20L", unit: "bucket", quantity: 100, unitRate: 320, gstRate: 0 }],
    });

    const detail = getProductById(bizId, paint.id, true);
    assert.ok(detail);
    assert.equal(detail.financialSummary.averagePurchaseCost, 310);
    assert.equal(detail.financialSummary.currentAvailableQty, 200);
    assert.equal(detail.financialSummary.currentStockInvestment, 62000);
  });

  it("Test 10: Sales return -> Stock, revenue, COGS, and profit adjusted accurately", () => {
    const plBefore = getProfitAndLoss(bizId, today, today);
    const invBefore = getProductById(bizId, cementId, true);
    assert.ok(invBefore);
    const qtyBefore = invBefore.product.stock_qty; // 80

    // Return 10 bags out of 20 bags sold @ ₹340 (cost ₹300/bag)
    processSalesReturn(bizId, userId, "Shopkeeper Owner", cementSaleInvoiceId, {
      itemId: cementSaleItemId,
      quantity: 10,
      condition: "sellable",
      reason: "Excess bags returned",
    });

    const invAfter = getProductById(bizId, cementId, true);
    assert.ok(invAfter);
    assert.equal(invAfter.product.stock_qty, qtyBefore + 10); // 90

    const plAfter = getProfitAndLoss(bizId, today, today);
    assert.equal(plBefore.netSales - plAfter.netSales, 3400);
    assert.equal(plBefore.cogs - plAfter.cogs, 3000);
    assert.equal(plBefore.grossProfit - plAfter.grossProfit, 400);
  });
});
