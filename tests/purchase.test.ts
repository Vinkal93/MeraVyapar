import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { createProduct, getProductById } from "../src/lib/inventory-service";
import { hasPermission } from "../src/lib/permissions";
import {
  createPurchase,
  deleteOrReversePurchase,
  getPurchaseDetails,
  processPurchaseReturn,
  recordPurchasePayment,
} from "../src/lib/purchase-service";

describe("Mera Vyapar Purchase Management & Supplier Ledger", () => {
  const db = getDb();
  const bizA = `biz_pur_a_${crypto.randomUUID()}`;
  const bizB = `biz_pur_b_${crypto.randomUUID()}`;
  const userId = `usr_pur_${crypto.randomUUID()}`;
  let supId = "";
  let prod1Id = "";
  let prod2Id = "";
  let partialPurchaseId = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Purchase Tester", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, plan, round_off_enabled) VALUES (?, ?, 'free', 0)"
    ).run(bizA, "Purchase Test Mart");
    db.prepare(
      "INSERT INTO businesses (id, name, plan, round_off_enabled) VALUES (?, ?, 'free', 0)"
    ).run(bizB, "Other Tenant");

    supId = `sup_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO suppliers (id, business_id, name, phone, balance) VALUES (?, ?, ?, ?, 0)"
    ).run(supId, bizA, "Apex Distributors", "+91 99887 76655");

    prod1Id = createProduct(bizA, userId, "Purchase Tester", {
      name: "Pur Item 1",
      sku: "PI-1",
      salePrice: 150,
      costPrice: 100,
      gstRate: 18,
      openingStock: 50,
    }).id;

    prod2Id = createProduct(bizA, userId, "Purchase Tester", {
      name: "Pur Item 2",
      sku: "PI-2",
      salePrice: 80,
      costPrice: 50,
      gstRate: 0,
      openingStock: 10,
    }).id;
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Multi-product cash purchase increases stock & computes GST", () => {
    const res = createPurchase(bizA, userId, "Purchase Tester", {
      supplierId: supId,
      supplierInvoiceNo: "SUP-001",
      items: [
        { productId: prod1Id, name: "Pur Item 1", quantity: 20, unitRate: 100, gstRate: 18 },
        { productId: prod2Id, name: "Pur Item 2", quantity: 10, unitRate: 50, gstRate: 0 },
      ],
      paymentMethod: "cash",
      amountPaid: 2860,
      idempotencyKey: "pur-cash-1",
    });

    // 20*100*1.18 = 2360 + 10*50 = 2860
    assert.equal(res.totalAmount, 2860);
    assert.equal(res.paymentStatus, "paid");
    assert.equal(getProductById(bizA, prod1Id, true)?.product.stock_qty, 70);
    assert.equal(getProductById(bizA, prod2Id, true)?.product.stock_qty, 20);
  });

  it("Partial payment updates supplier payable balance and supports subsequent bank payment", () => {
    const res = createPurchase(bizA, userId, "Purchase Tester", {
      supplierId: supId,
      items: [{ productId: prod2Id, name: "Pur Item 2", quantity: 20, unitRate: 50, gstRate: 0 }],
      paymentMethod: "upi",
      paymentReference: "UPI-1122",
      amountPaid: 400,
      idempotencyKey: "pur-partial-1",
    });
    partialPurchaseId = res.purchaseId;
    assert.equal(res.totalAmount, 1000);
    assert.equal(res.balanceDue, 600);
    assert.equal(res.paymentStatus, "partially_paid");

    const supRow = db.prepare("SELECT balance FROM suppliers WHERE id = ?").get(supId) as {
      balance: number;
    };
    assert.equal(supRow.balance, 600);

    const next = recordPurchasePayment(bizA, userId, "Purchase Tester", partialPurchaseId, {
      amount: 600,
      paymentMethod: "bank_transfer",
      referenceNo: "NEFT-4455",
    });
    assert.equal(next.balanceDue, 0);
    assert.equal(next.paymentStatus, "paid");
  });

  it("Purchase return reduces stock and supplier payable", () => {
    const creditPur = createPurchase(bizA, userId, "Purchase Tester", {
      supplierId: supId,
      items: [{ productId: prod2Id, name: "Pur Item 2", quantity: 10, unitRate: 50, gstRate: 0 }],
      amountPaid: 0,
      idempotencyKey: "pur-credit-ret",
    });
    assert.equal(creditPur.balanceDue, 500);

    const detail = getPurchaseDetails(bizA, creditPur.purchaseId);
    const itemId = String(detail?.items[0]?.id);
    const beforeStock = getProductById(bizA, prod2Id, true)?.product.stock_qty ?? 0;

    const ret = processPurchaseReturn(bizA, userId, "Purchase Tester", creditPur.purchaseId, {
      itemId,
      quantity: 4,
      reason: "Damaged batch",
    });
    assert.equal(ret.refundAmount, 200);
    assert.equal(
      getProductById(bizA, prod2Id, true)?.product.stock_qty,
      beforeStock - 4
    );
  });

  it("Deleting/reversing confirmed purchase reverses stock & ledger cleanly", () => {
    const beforeStock = getProductById(bizA, prod2Id, true)?.product.stock_qty ?? 0;
    const pur = createPurchase(bizA, userId, "Purchase Tester", {
      supplierId: supId,
      items: [{ productId: prod2Id, name: "Pur Item 2", quantity: 5, unitRate: 50, gstRate: 0 }],
      amountPaid: 0,
      idempotencyKey: "pur-rev-test",
    });
    assert.equal(
      getProductById(bizA, prod2Id, true)?.product.stock_qty,
      beforeStock + 5
    );

    const del = deleteOrReversePurchase(bizA, userId, "Purchase Tester", pur.purchaseId);
    assert.equal(del.mode, "reversed");
    assert.equal(getProductById(bizA, prod2Id, true)?.product.stock_qty, beforeStock);
  });

  it("Enforces tenant isolation and RBAC permissions", () => {
    assert.equal(getPurchaseDetails(bizB, partialPurchaseId), null);
    assert.equal(hasPermission("cashier", "purchase:create"), false);
    assert.equal(hasPermission("manager", "purchase:edit"), true);
    assert.equal(hasPermission("owner", "purchase:delete"), true);
  });
});
