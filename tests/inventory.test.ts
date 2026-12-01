import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import {
  adjustProductStock,
  applyStockMovement,
  createProduct,
  getInventorySummary,
  getProductById,
  getProducts,
  reverseTransactionMovements,
} from "../src/lib/inventory-service";
import { hasPermission } from "../src/lib/permissions";

describe("Mera Vyapar Inventory & Stock Ledger Engine", () => {
  const db = getDb();
  const bizA = `biz_test_a_${crypto.randomUUID()}`;
  const bizB = `biz_test_b_${crypto.randomUUID()}`;
  const userId = `usr_test_${crypto.randomUUID()}`;
  let productId = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Test Owner", `${userId}@example.in`, "hash");

    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizA, "Test Business A");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizB, "Test Business B");
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Scenario 1: Create product with opening stock of 100 pieces", () => {
    const created = createProduct(bizA, userId, "Test Owner", {
      name: "Test Ball Pen",
      sku: "TBP-100",
      barcode: "890000000100",
      category: "Stationery",
      salePrice: 20,
      costPrice: 12,
      openingStock: 100,
      lowStockThreshold: 10,
    });
    productId = created.id;
    assert.equal(created.stock_qty, 100);
    assert.equal(created.stock_status, "in_stock");
  });

  it("Scenario 2: Confirmed purchase of 50 pieces increases stock to 150", () => {
    const res = applyStockMovement(db, {
      businessId: bizA,
      productId,
      movementType: "purchase_received",
      quantity: 50,
      referenceId: "pur_test_1",
      referenceNo: "PUR-T1",
      userId,
      userName: "Test Owner",
      idempotencyKey: "pur_test_1",
    });
    assert.equal(res.resultingQty, 150);
  });

  it("Scenario 3: Confirmed sale of 20 pieces decreases stock to 130", () => {
    const res = applyStockMovement(db, {
      businessId: bizA,
      productId,
      movementType: "sale",
      quantity: 20,
      referenceId: "inv_test_1",
      referenceNo: "INV-T1",
      userId,
      userName: "Test Owner",
      idempotencyKey: "inv_test_1",
    });
    assert.equal(res.resultingQty, 130);
  });

  it("Scenario 4: Sales return of 5 pieces increases stock to 135", () => {
    const res = applyStockMovement(db, {
      businessId: bizA,
      productId,
      movementType: "sales_return",
      quantity: 5,
      referenceId: "sr_test_1",
      userId,
      userName: "Test Owner",
      idempotencyKey: "sr_test_1",
    });
    assert.equal(res.resultingQty, 135);
  });

  it("Scenario 5: Purchase return of 10 pieces decreases stock to 125", () => {
    const res = applyStockMovement(db, {
      businessId: bizA,
      productId,
      movementType: "purchase_return",
      quantity: 10,
      referenceId: "pr_test_1",
      userId,
      userName: "Test Owner",
      idempotencyKey: "pr_test_1",
    });
    assert.equal(res.resultingQty, 125);
  });

  it("Scenario 6: Physical count set to 120 records -5 adjustment", () => {
    const res = adjustProductStock(bizA, userId, "Test Owner", {
      productId,
      adjustmentType: "set_physical",
      quantity: 120,
      reason: "Physical audit",
    });
    assert.equal(res.previousQty, 125);
    assert.equal(res.resultingQty, 120);
  });

  it("Scenario 7 & 8: Low stock (<= threshold) and Out of stock (<= 0) status", () => {
    adjustProductStock(bizA, userId, "Test Owner", {
      productId,
      adjustmentType: "set_physical",
      quantity: 8,
      reason: "Low stock test",
    });
    let summary = getInventorySummary(bizA);
    assert.equal(summary.lowStockItems, 1);
    assert.equal(summary.outOfStockItems, 0);

    adjustProductStock(bizA, userId, "Test Owner", {
      productId,
      adjustmentType: "set_physical",
      quantity: 0,
      reason: "Out of stock test",
    });
    summary = getInventorySummary(bizA);
    assert.equal(summary.outOfStockItems, 1);
  });

  it("Scenario 9: Transaction cancellation reverses original impact exactly once", () => {
    applyStockMovement(db, {
      businessId: bizA,
      productId,
      movementType: "purchase_received",
      quantity: 25,
      referenceId: "pur_cancel_test",
      referenceNo: "PUR-C1",
      userId,
      userName: "Test Owner",
      idempotencyKey: "pur_cancel_test",
    });
    reverseTransactionMovements(db, bizA, "pur_cancel_test", userId, "Test Owner");
    // Second call must be a no-op
    reverseTransactionMovements(db, bizA, "pur_cancel_test", userId, "Test Owner");

    const detail = getProductById(bizA, productId, true);
    assert.equal(detail?.product.stock_qty, 0);
  });

  it("Scenario 10: Tenant isolation prevents Business B from accessing Business A product", () => {
    const crossTenant = getProductById(bizB, productId, true);
    assert.equal(crossTenant, null);
    const listB = getProducts(bizB, {});
    assert.equal(listB.total, 0);
  });

  it("Rejects duplicate SKU and duplicate barcode within same business", () => {
    assert.throws(
      () =>
        createProduct(bizA, userId, "Test Owner", {
          name: "Duplicate SKU Product",
          sku: "TBP-100",
          salePrice: 15,
        }),
      /already exists/
    );
    assert.throws(
      () =>
        createProduct(bizA, userId, "Test Owner", {
          name: "Duplicate Barcode Product",
          sku: "TBP-101",
          barcode: "890000000100",
          salePrice: 15,
        }),
      /already exists/
    );
  });

  it("Enforces RBAC permissions (cashier cannot adjust stock or delete)", () => {
    assert.equal(hasPermission("cashier", "inventory:view"), true);
    assert.equal(hasPermission("cashier", "inventory:adjust_stock"), false);
    assert.equal(hasPermission("cashier", "inventory:delete"), false);
    assert.equal(hasPermission("owner", "inventory:delete"), true);
  });
});
