import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import {
  adjustProductStock,
  createProduct,
} from "../src/lib/inventory-service";
import { createSalesInvoice } from "../src/lib/sales-service";
import { createPurchase } from "../src/lib/purchase-service";
import { createCustomer } from "../src/lib/customer-service";
import { createSupplier } from "../src/lib/supplier-service";
import { hasPermission } from "../src/lib/permissions";
import {
  getAuditLogs,
  getAuditSummary,
  getStaffActivitySummary,
  recordAuditEvent,
} from "../src/lib/audit-service";
import { getReportData, getReportsOverview } from "../src/lib/reports-service";

describe("Mera Vyapar Reports & Activity Log Module", () => {
  const db = getDb();
  const bizA = `biz_rep_a_${crypto.randomUUID()}`;
  const bizB = `biz_rep_b_${crypto.randomUUID()}`;
  const userId = `usr_rep_${crypto.randomUUID()}`;
  let prodId = "";
  let supId = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Report Owner", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, plan, round_off_enabled) VALUES (?, ?, 'free', 0)"
    ).run(bizA, "Report Test Mart");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizB, "Isolated Tenant Biz");

    prodId = createProduct(bizA, userId, "Report Owner", {
      name: "Report Item",
      sku: "REP-1",
      salePrice: 200,
      costPrice: 120,
      gstRate: 18,
      openingStock: 20,
    }).id;

    adjustProductStock(bizA, userId, "Report Owner", {
      productId: prodId,
      adjustmentType: "increase",
      quantity: 5,
      reason: "Initial restock",
    });

    const sup = createSupplier(bizA, userId, "Report Owner", {
      name: "Report Supplier",
      phone: "9876543210",
    });
    supId = String((sup as { id: string }).id);

    createCustomer(bizA, userId, "Report Owner", {
      name: "Report Customer",
      phone: "9123456780",
    });

    createPurchase(bizA, userId, "Report Owner", {
      supplierId: supId,
      supplierInvoiceNo: "RSUP-1",
      items: [
        {
          productId: prodId,
          name: "Report Item",
          quantity: 10,
          unitRate: 120,
          gstRate: 18,
        },
      ],
      paymentMethod: "cash",
      amountPaid: 1416,
      idempotencyKey: "rep-pur-1",
    });

    createSalesInvoice(
      bizA,
      userId,
      "Report Owner",
      {
        items: [
          {
            productId: prodId,
            name: "Report Item",
            quantity: 4,
            unitPrice: 200,
          },
        ],
        paymentMethod: "upi",
        paymentReference: "UTR-REP-1",
        amountReceived: 944,
        idempotencyKey: "rep-sale-1",
      },
      { canDiscount: true, canPriceOverride: true }
    );

    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    db.prepare(
      `INSERT INTO expenses (id, business_id, title, amount, expense_date)
       VALUES (?, ?, 'Shop Rent', 100, ?)`
    ).run(crypto.randomUUID(), bizA, today);
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Enforces RBAC permissions for reports and audit trail", () => {
    assert.equal(hasPermission("owner", "reports:financial"), true);
    assert.equal(hasPermission("owner", "audit:view_sensitive"), true);
    assert.equal(hasPermission("manager", "reports:financial"), true);
    assert.equal(hasPermission("manager", "audit:view_sensitive"), false);
    assert.equal(hasPermission("cashier", "reports:financial"), false);
    assert.equal(hasPermission("cashier", "audit:view"), false);
  });

  it("Computes real Sales, Purchases, Gross Profit, Net Profit, and GST reports", () => {
    const overview = getReportsOverview(bizA, "thisMonth");
    assert.equal(overview.totalSales, 944);
    assert.equal(overview.totalPurchases, 1416);
    // Ex-tax sales = 800; COGS = 4 * 120 = 480 -> Gross Profit = 320; Expense = 100 -> Net Profit = 220
    assert.equal(overview.grossProfit, 320);
    assert.equal(overview.netProfit, 220);

    const invReport = getReportData(bizA, "inventory_valuation", "thisMonth");
    assert.equal(invReport.rows.length, 1);
    // Stock = 20 + 5 + 10 - 4 = 31 units
    assert.equal(invReport.rows[0][3], "31 pcs");

    const gstReport = getReportData(bizA, "gst_summary", "thisMonth");
    assert.ok(gstReport.rows.length >= 2);
  });

  it("Records real audit logs across modules with before/after states and redaction", () => {
    const summary = getAuditSummary(bizA);
    assert.ok(summary.totalActivities >= 6);

    const invLogs = getAuditLogs(bizA, { module: "inventory" });
    const stockAdjust = invLogs.items.find(
      (i) => i.action_type === "Stock Adjusted"
    );
    assert.ok(stockAdjust);
    assert.match(String(stockAdjust.before_state), /"stock_qty":20/);
    assert.match(String(stockAdjust.after_state), /"stock_qty":25/);

    // Secret redaction & idempotency
    recordAuditEvent(db, {
      businessId: bizA,
      userId,
      userName: "Report Owner",
      userRole: "owner",
      module: "security",
      actionType: "API Key Updated",
      description: "Rotated credentials",
      afterState: {
        password: "super-secret-password",
        token: "tok_123",
        bank_account_number: "999988887777",
        label: "safe",
      },
      idempotencyKey: "audit-redact-1",
    });
    recordAuditEvent(db, {
      businessId: bizA,
      userId,
      userName: "Report Owner",
      userRole: "owner",
      module: "security",
      actionType: "API Key Updated",
      description: "Duplicate retry",
      idempotencyKey: "audit-redact-1",
    });

    const secLogs = getAuditLogs(bizA, { module: "security" });
    assert.equal(secLogs.items.length, 1);
    const afterJson = JSON.parse(String(secLogs.items[0].after_state));
    assert.equal(afterJson.password, "[REDACTED]");
    assert.equal(afterJson.token, "[REDACTED]");
    assert.equal(afterJson.bank_account_number, "[REDACTED]");
    assert.equal(afterJson.label, "safe");

    const staff = getStaffActivitySummary(bizA);
    assert.equal(staff.length, 1);
    assert.ok(Number(staff[0].total_actions) >= 7);
  });

  it("Enforces strict tenant isolation for reports and audit logs", () => {
    const otherOverview = getReportsOverview(bizB, "today");
    assert.equal(otherOverview.totalSales, 0);
    assert.equal(otherOverview.totalPurchases, 0);

    const otherLogs = getAuditLogs(bizB);
    assert.equal(otherLogs.total, 0);
  });
});
