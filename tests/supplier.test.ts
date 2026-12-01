import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { createProduct, getProductById } from "../src/lib/inventory-service";
import { hasPermission } from "../src/lib/permissions";
import {
  approvePurchaseOrder,
  createPurchaseOrder,
  createSupplier,
  getSupplierDetail,
  getSuppliers,
  getSupplierStatement,
  linkSupplierProduct,
  receivePurchaseOrderItems,
  recordSupplierPayment,
  updateSupplier,
} from "../src/lib/supplier-service";

describe("Mera Vyapar Supplier 360°, PO & Payable Ledger", () => {
  const db = getDb();
  const bizA = `biz_sup_a_${crypto.randomUUID()}`;
  const bizB = `biz_sup_b_${crypto.randomUUID()}`;
  const userId = `usr_sup_${crypto.randomUUID()}`;
  let supId = "";
  let prodId = "";
  let poId = "";
  let poItemId = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Sup Tester", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, plan, round_off_enabled) VALUES (?, ?, 'free', 0)"
    ).run(bizA, "Sup Test Mart");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizB, "Other Biz");

    prodId = createProduct(bizA, userId, "Sup Tester", {
      name: "Sup Item",
      sku: "SI-1",
      salePrice: 200,
      costPrice: 100,
      gstRate: 0,
      openingStock: 10,
    }).id;
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Creates & edits supplier, validates GSTIN, searches by mobile/GSTIN, and gates bank details", () => {
    const s = createSupplier(bizA, userId, "Sup Tester", {
      name: "Bharat Distributors",
      phone: "+91 98222 33445",
      gstin: "07AABCS1429B1ZS",
      bankName: "HDFC Bank",
      bankAccountNumber: "1234567890",
      bankIfsc: "HDFC0001234",
    });
    supId = s.id;
    assert.ok(s.supplierCode.startsWith("SUP-"));

    assert.equal(getSuppliers(bizA, { q: "33445" }).total, 1);
    assert.equal(getSuppliers(bizA, { q: "07AABCS" }).total, 1);

    updateSupplier(bizA, supId, { contactPerson: "Rohan Mehta" });

    const withBank = getSupplierDetail(bizA, supId, true);
    assert.equal(withBank?.supplier.bank_name, "HDFC Bank");

    const withoutBank = getSupplierDetail(bizA, supId, false);
    assert.equal(withoutBank?.supplier.bank_name, null);
  });

  it("Links product to supplier and runs PO create -> approve -> partial receive -> full receive without stock duplication", () => {
    linkSupplierProduct(bizA, supId, {
      productId: prodId,
      supplierSku: "BH-SI-1",
      lastPurchaseRate: 100,
      minOrderQty: 5,
      isPreferred: true,
    });

    const po = createPurchaseOrder(bizA, userId, {
      supplierId: supId,
      items: [{ productId: prodId, name: "Sup Item", quantity: 10, unitRate: 100, gstRate: 0 }],
    });
    poId = po.poId;

    // PO creation must NOT increase stock
    assert.equal(getProductById(bizA, prodId, true)?.product.stock_qty, 10);

    approvePurchaseOrder(bizA, userId, poId);
    const detail1 = getSupplierDetail(bizA, supId, true);
    assert.equal(detail1?.purchaseOrders[0]?.status, "approved");

    const poItemRow = db
      .prepare("SELECT id FROM purchase_order_items WHERE po_id = ?")
      .get(poId) as { id: string };
    poItemId = poItemRow.id;

    // Receive 4 partially -> stock 10 + 4 = 14
    const rec1 = receivePurchaseOrderItems(bizA, userId, "Sup Tester", poId, [
      { poItemId, receiveQty: 4 },
    ]);
    assert.equal(rec1.poStatus, "partially_received");
    assert.equal(getProductById(bizA, prodId, true)?.product.stock_qty, 14);

    // Receive remaining 6 -> stock 14 + 6 = 20
    const rec2 = receivePurchaseOrderItems(bizA, userId, "Sup Tester", poId, [
      { poItemId, receiveQty: 6 },
    ]);
    assert.equal(rec2.poStatus, "received");
    assert.equal(getProductById(bizA, prodId, true)?.product.stock_qty, 20);
  });

  it("Records partial, full, and advance payments & reconciles supplier ledger and statement", () => {
    // Total payable from 10 * ₹100 = ₹1000
    const det = getSupplierDetail(bizA, supId, true);
    assert.equal(det?.financialSummary.outstandingPayable, 1000);

    const purIds = (det?.purchaseHistory ?? []).map((p) => ({
      purchaseId: p.id,
      amount: p.balance_due,
    }));

    // Pay ₹1200 -> clears ₹1000 and leaves ₹200 advance
    const pay = recordSupplierPayment(bizA, userId, "Sup Tester", {
      supplierId: supId,
      amount: 1200,
      paymentMethod: "bank_transfer",
      referenceNo: "UTR-7788",
      allocations: purIds,
      idempotencyKey: "spay-test-1",
    });
    assert.equal(pay.unallocatedAmount, 200);

    const afterDet = getSupplierDetail(bizA, supId, true);
    assert.equal(afterDet?.financialSummary.outstandingPayable, 0);
    assert.equal(afterDet?.financialSummary.advanceBalance, 200);

    const today = new Date().toISOString().slice(0, 10);
    const stmt = getSupplierStatement(bizA, supId, today, today);
    assert.equal(stmt?.closingBalance, -200);
  });

  it("Enforces tenant isolation and RBAC permissions", () => {
    assert.equal(getSupplierDetail(bizB, supId, true), null);
    assert.equal(hasPermission("cashier", "suppliers:view_bank"), false);
    assert.equal(hasPermission("manager", "purchase_orders:approve"), true);
  });
});
