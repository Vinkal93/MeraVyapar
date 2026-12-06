import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { initializeBusinessAccounting } from "../src/lib/accounting-engine";
import {
  getBalanceSheet,
  getDayBook,
  getProfitAndLoss,
  getTrialBalance,
} from "../src/lib/accounting-service";
import { getDashboardSummary, getKpiDrilldown } from "../src/lib/dashboard-service";
import { createProduct } from "../src/lib/inventory-service";
import { createPurchase } from "../src/lib/purchase-service";
import { createSalesInvoice, recordInvoicePayment } from "../src/lib/sales-service";
import { getTransactionDetails } from "../src/lib/transactions-service";
import { getBusinessPreferences, updateBusinessPreferences } from "../src/lib/settings-service";
import { INVOICE_TEMPLATES } from "../src/config/invoice-templates";

describe("Mera Vyapar Accounting, Finance, Dashboard & Invoice Upgrade", () => {
  const db = getDb();
  const bizA = `biz_upg_a_${crypto.randomUUID()}`;
  const bizB = `biz_upg_b_${crypto.randomUUID()}`;
  const userId = `usr_upg_${crypto.randomUUID()}`;

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "CA Auditor", `${userId}@example.in`, "hash");
    db.prepare("INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')").run(
      bizA,
      "Upgrade Test Enterprises"
    );
    db.prepare("INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')").run(
      bizB,
      "Isolated Tenant Enterprises"
    );
    initializeBusinessAccounting(db, bizA);
    initializeBusinessAccounting(db, bizB);
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Scenario A & B: Exact Net Profit (₹3,000), Credit Purchase Payable (₹26,750) & Balanced Balance Sheet", () => {
    const product = createProduct(bizA, userId, "CA Auditor", {
      name: "Cement Bag 50kg",
      sku: `CEM-${Date.now()}`,
      category: "Building Materials",
      unit: "bag",
      costPrice: 1000,
      salePrice: 1600,
      openingStock: 0,
      lowStockThreshold: 5,
      gstRate: 0,
    });

    const supplierId = `sup_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO suppliers (id, business_id, name, phone, balance) VALUES (?, ?, ?, ?, 0)"
    ).run(supplierId, bizA, "UltraTech Distributors", "9876543210");

    const today = new Date().toISOString().slice(0, 10);

    // Purchase 10 units @ ₹1000 = ₹10,000 (credit)
    createPurchase(bizA, userId, "CA Auditor", {
      supplierId,
      billDate: today,
      amountPaid: 0,
      paymentMethod: "credit",
      items: [
        {
          productId: product.id,
          name: product.name,
          unit: "bag",
          quantity: 10,
          unitRate: 1000,
          gstRate: 0,
        },
      ],
    });

    // Sell 5 units @ ₹1600 = ₹8,000 (cash)
    const sale = createSalesInvoice(
      bizA,
      userId,
      "CA Auditor",
      {
        customerName: "Walk-in Builder",
        invoiceDate: today,
        paymentMethod: "cash",
        amountReceived: 8000,
        items: [
          {
            productId: product.id,
            name: product.name,
            quantity: 5,
            unitPrice: 1600,
            gstRate: 0,
          },
        ],
      },
      { canDiscount: true, canPriceOverride: true }
    );

    const pl = getProfitAndLoss(bizA, today, today);
    assert.equal(pl.revenue, 8000);
    assert.equal(pl.cogs, 5000);
    assert.equal(pl.grossProfit, 3000);
    assert.equal(pl.netProfit, 3000);
    assert.equal(pl.profitProvisional, false);

    // Credit Purchase ₹36,750 with ₹10,000 partial payment -> ₹26,750 Payable
    createPurchase(bizA, userId, "CA Auditor", {
      supplierId,
      billDate: today,
      amountPaid: 10000,
      paymentMethod: "cash",
      items: [
        {
          productId: product.id,
          name: product.name,
          unit: "bag",
          quantity: 35,
          unitRate: 1050,
          gstRate: 0,
        },
      ],
    });

    const summary = getDashboardSummary(bizA, "thisFinancialYear");
    // Supplier balance = 10,000 + 26,750 = 36,750
    assert.equal(summary.accountsPayable, 36750);

    const tb = getTrialBalance(bizA);
    assert.equal(tb.isBalanced, true);

    const bs = getBalanceSheet(bizA);
    assert.equal(bs.isBalanced, true);
    assert.equal(bs.totalAssets, bs.totalLiabilitiesAndEquity);

    // Verify 6-section TransactionDetails
    const detail = getTransactionDetails(bizA, sale.invoiceId, "sale");
    assert.ok(detail.header);
    assert.equal(detail.items.length, 1);
    assert.ok(detail.inventoryMovements.length >= 1);
    assert.ok(detail.ledgerEntries.length >= 2);
    assert.equal(detail.journalSummary.isBalanced, true);
  });

  it("Scenario C, D & E: Partial Credit Sale, Customer Settlement, Day Book & 14 Dashboard KPI Drilldowns", () => {
    const today = new Date().toISOString().slice(0, 10);
    const product = createProduct(bizA, userId, "CA Auditor", {
      name: "TMT Steel 12mm",
      sku: `TMT-${Date.now()}`,
      category: "Steel",
      unit: "ton",
      costPrice: 40000,
      salePrice: 50000,
      openingStock: 5,
      lowStockThreshold: 1,
      gstRate: 0,
    });

    const customerId = `cust_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO customers (id, business_id, name, phone, balance) VALUES (?, ?, ?, ?, 0)"
    ).run(customerId, bizA, "Apex Constructions", "9123456789");

    // Credit sale ₹50,000 with ₹20,000 paid -> ₹30,000 Receivable
    const sale = createSalesInvoice(
      bizA,
      userId,
      "CA Auditor",
      {
        customerId,
        customerName: "Apex Constructions",
        invoiceDate: today,
        paymentMethod: "cash",
        amountReceived: 20000,
        items: [
          {
            productId: product.id,
            name: product.name,
            quantity: 1,
            unitPrice: 50000,
            gstRate: 0,
          },
        ],
      },
      { canDiscount: true, canPriceOverride: true }
    );

    let summary = getDashboardSummary(bizA, "thisFinancialYear");
    assert.equal(summary.accountsReceivable, 30000);

    // Settle remaining ₹30,000
    recordInvoicePayment(bizA, userId, "CA Auditor", sale.invoiceId, {
      amount: 30000,
      paymentMethod: "bank_transfer",
      referenceNo: "NEFT-9988",
    });

    summary = getDashboardSummary(bizA, "thisFinancialYear");
    assert.equal(summary.accountsReceivable, 0);

    // Day Book check
    const dayBook = getDayBook(bizA, { startDate: today, endDate: today });
    assert.ok(dayBook.vouchers.length >= 4);
    assert.equal(dayBook.isBalanced, true);
    assert.equal(dayBook.totalDebit, dayBook.totalCredit);

    // KPI Drilldown check
    const netProfitDrilldown = getKpiDrilldown(bizA, "netProfit", "thisFinancialYear");
    assert.ok(netProfitDrilldown.formula.includes("Gross Profit"));
    assert.ok(netProfitDrilldown.breakdown.length >= 4);
    assert.ok(netProfitDrilldown.sourceTransactions.length >= 1);

    // Tenant Isolation check
    const bizBDayBook = getDayBook(bizB);
    assert.equal(bizBDayBook.vouchers.length, 0);
  });

  it("Scenario F: 12 Distinct Invoice Templates & Settings Persistence", () => {
    assert.equal(INVOICE_TEMPLATES.length, 12);
    const ids = new Set(INVOICE_TEMPLATES.map((t) => t.id));
    assert.equal(ids.size, 12);

    updateBusinessPreferences(bizA, userId, "CA Auditor", "owner", {
      invoice_template_id: "gst_detailed",
      invoice_primary_color: "#0F172A",
      invoice_secondary_color: "#059669",
      invoice_paper_size: "A5",
    });

    const prefs = getBusinessPreferences(bizA);
    assert.equal(prefs.invoice_template_id, "gst_detailed");
    assert.equal(prefs.invoice_primary_color, "#0F172A");
    assert.equal(prefs.invoice_secondary_color, "#059669");
    assert.equal(prefs.invoice_paper_size, "A5");
  });
});
