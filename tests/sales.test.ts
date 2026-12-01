import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { createProduct, getProductById } from "../src/lib/inventory-service";
import { calculateInvoiceTotals } from "../src/lib/sales-calc";
import {
  cancelSalesInvoice,
  createSalesInvoice,
  getInvoiceDetails,
  recordInvoicePayment,
} from "../src/lib/sales-service";

describe("Mera Vyapar Sales & Billing Engine", () => {
  const db = getDb();
  const bizId = `biz_sales_${crypto.randomUUID()}`;
  const userId = `usr_sales_${crypto.randomUUID()}`;
  let prod1Id = "";
  let prod2Id = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Sales Tester", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, plan, round_off_enabled) VALUES (?, ?, 'free', 0)"
    ).run(bizId, "Sales Test Mart");

    const p1 = createProduct(bizId, userId, "Sales Tester", {
      name: "Item 100",
      sku: "ITM-100",
      salePrice: 100,
      costPrice: 60,
      gstRate: 0,
      openingStock: 20,
    });
    prod1Id = p1.id;

    const p2 = createProduct(bizId, userId, "Sales Tester", {
      name: "Item GST 18",
      sku: "ITM-GST18",
      salePrice: 100,
      costPrice: 60,
      gstRate: 18,
      openingStock: 20,
    });
    prod2Id = p2.id;
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id = ?").run(bizId);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Scenario 1 & 2: Calculates subtotal for ₹100 x 2 and updates on second item", () => {
    const c1 = calculateInvoiceTotals({
      items: [{ quantity: 2, unitPrice: 100, gstRate: 0 }],
    });
    assert.equal(c1.subtotal, 200);

    const c2 = calculateInvoiceTotals({
      items: [
        { quantity: 2, unitPrice: 100, gstRate: 0 },
        { quantity: 1, unitPrice: 50, gstRate: 0 },
      ],
    });
    assert.equal(c2.subtotal, 250);
  });

  it("Scenario 3: Applies 10% discount to ₹200 = ₹20", () => {
    const c = calculateInvoiceTotals({
      items: [{ quantity: 2, unitPrice: 100, gstRate: 0 }],
      discountType: "percent",
      discountValue: 10,
    });
    assert.equal(c.billDiscountAmount, 20);
    assert.equal(c.totalAmount, 180);
  });

  it("Scenario 4: Applies 18% GST (CGST 9% + SGST 9%) and tax-inclusive pricing", () => {
    const excl = calculateInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 100, gstRate: 18, taxInclusive: false }],
    });
    assert.equal(excl.cgstAmount, 9);
    assert.equal(excl.sgstAmount, 9);
    assert.equal(excl.totalAmount, 118);

    const incl = calculateInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 118, gstRate: 18, taxInclusive: true }],
    });
    assert.equal(incl.taxableTotal, 100);
    assert.equal(incl.taxTotal, 18);
    assert.equal(incl.totalAmount, 118);
  });

  it("Scenario 5 & 7: Full cash-paid bill deducts 5 from stock of 20 -> 15", () => {
    const res = createSalesInvoice(
      bizId,
      userId,
      "Sales Tester",
      {
        items: [
          {
            productId: prod1Id,
            name: "Item 100",
            quantity: 5,
            unitPrice: 100,
          },
        ],
        paymentMethod: "cash",
        amountReceived: 500,
        idempotencyKey: "sale-scn-5",
      },
      { canDiscount: true, canPriceOverride: true }
    );
    assert.equal(res.paymentStatus, "paid");
    assert.equal(res.balanceDue, 0);

    const detail = getProductById(bizId, prod1Id, true);
    assert.equal(detail?.product.stock_qty, 15);
  });

  it("Scenario 6: Partially paid bill tracks balance due and allows subsequent payment", () => {
    const res = createSalesInvoice(
      bizId,
      userId,
      "Sales Tester",
      {
        items: [
          {
            productId: prod2Id,
            name: "Item GST 18",
            quantity: 1,
            unitPrice: 100,
          },
        ],
        paymentMethod: "upi",
        paymentReference: "UTR-9988",
        amountReceived: 50,
        idempotencyKey: "sale-scn-6",
      },
      { canDiscount: true, canPriceOverride: true }
    );
    assert.equal(res.totalAmount, 118);
    assert.equal(res.paymentStatus, "partially_paid");
    assert.equal(res.balanceDue, 68);

    const nextPay = recordInvoicePayment(bizId, userId, "Sales Tester", res.invoiceId, {
      amount: 68,
      paymentMethod: "cash",
    });
    assert.equal(nextPay.balanceDue, 0);
    assert.equal(nextPay.paymentStatus, "paid");
  });

  it("Scenario 8: Rejects selling more than available stock", () => {
    assert.throws(
      () =>
        createSalesInvoice(
          bizId,
          userId,
          "Sales Tester",
          {
            items: [
              {
                productId: prod1Id,
                name: "Item 100",
                quantity: 999,
                unitPrice: 100,
              },
            ],
          },
          { canDiscount: true, canPriceOverride: true }
        ),
      /Insufficient stock/
    );
  });

  it("Scenario 9: Idempotency prevents duplicate invoice on double submit", () => {
    const first = createSalesInvoice(
      bizId,
      userId,
      "Sales Tester",
      {
        items: [{ productId: prod1Id, name: "Item 100", quantity: 1, unitPrice: 100 }],
        idempotencyKey: "idem-dup-key",
      },
      { canDiscount: true, canPriceOverride: true }
    );
    const second = createSalesInvoice(
      bizId,
      userId,
      "Sales Tester",
      {
        items: [{ productId: prod1Id, name: "Item 100", quantity: 1, unitPrice: 100 }],
        idempotencyKey: "idem-dup-key",
      },
      { canDiscount: true, canPriceOverride: true }
    );
    assert.equal(first.invoiceId, second.invoiceId);
    assert.equal(second.idempotentHit, true);
  });

  it("Scenario 10: Cancelling a confirmed sale reverses stock exactly once", () => {
    const beforeQty = getProductById(bizId, prod1Id, true)?.product.stock_qty ?? 0;
    const sale = createSalesInvoice(
      bizId,
      userId,
      "Sales Tester",
      {
        items: [{ productId: prod1Id, name: "Item 100", quantity: 3, unitPrice: 100 }],
        idempotencyKey: "sale-cancel-10",
      },
      { canDiscount: true, canPriceOverride: true }
    );
    assert.equal(
      getProductById(bizId, prod1Id, true)?.product.stock_qty,
      beforeQty - 3
    );

    cancelSalesInvoice(bizId, userId, "Sales Tester", sale.invoiceId, "Test cancel");
    assert.equal(getProductById(bizId, prod1Id, true)?.product.stock_qty, beforeQty);
  });

  it("Scenario 11 & 12: Walk-in bill does not create permanent customer & saved snapshot retrieves cleanly", () => {
    const custCountBefore = (
      db.prepare("SELECT COUNT(*) as c FROM customers WHERE business_id = ?").get(bizId) as {
        c: number;
      }
    ).c;

    const sale = createSalesInvoice(
      bizId,
      userId,
      "Sales Tester",
      {
        items: [{ productId: prod1Id, name: "Item 100", quantity: 1, unitPrice: 100 }],
        customerName: "Walk-in Guest",
        idempotencyKey: "sale-walkin-11",
      },
      { canDiscount: true, canPriceOverride: true }
    );

    const custCountAfter = (
      db.prepare("SELECT COUNT(*) as c FROM customers WHERE business_id = ?").get(bizId) as {
        c: number;
      }
    ).c;
    assert.equal(custCountAfter, custCountBefore);

    const snapshot = getInvoiceDetails(bizId, sale.invoiceId);
    assert.equal(snapshot?.invoice.invoice_no, sale.invoiceNo);
    assert.equal(snapshot?.items.length, 1);
  });
});
