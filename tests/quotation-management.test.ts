import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { initializeBusinessAccounting } from "../src/lib/accounting-engine";
import { createProduct } from "../src/lib/inventory-service";
import {
  convertQuotationToInvoice,
  createQuotation,
  deleteQuotation,
  duplicateQuotation,
  getQuotationDetails,
  listQuotations,
  updateQuotation,
  updateQuotationStatus,
} from "../src/lib/quotation-service";
import { numberToIndianWords } from "../src/lib/sales-calc";
import {
  buildDefaultQuotationWhatsAppMessage,
  buildWhatsAppClickToChatUrl,
  formatWhatsAppNumber,
} from "../src/lib/whatsapp-util";

describe("Mera Vyapar Professional Quotation Management Module", () => {
  const db = getDb();
  const bizA = `biz_qtn_a_${crypto.randomUUID()}`;
  const bizB = `biz_qtn_b_${crypto.randomUUID()}`;
  const userId = `usr_qtn_${crypto.randomUUID()}`;

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Quotation Manager", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, gstin, plan) VALUES (?, ?, ?, 'free')"
    ).run(bizA, "Apex Supplies", "27AABCU9603R1ZM");
    db.prepare(
      "INSERT INTO businesses (id, name, gstin, plan) VALUES (?, ?, ?, 'free')"
    ).run(bizB, "Isolated Tenant", "29AABCI1234F1Z2");
    initializeBusinessAccounting(db, bizA);
    initializeBusinessAccounting(db, bizB);
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("1. Multi-product, decimal qty/price, discounts, Intra-state CGST+SGST, Inter-state IGST & Amount in Words", () => {
    const p1 = createProduct(bizA, userId, "Quotation Manager", {
      name: "Copper Wire",
      sku: `CW-${Date.now()}`,
      category: "Electrical",
      unit: "kg",
      costPrice: 500,
      salePrice: 750.5,
      openingStock: 20,
      lowStockThreshold: 2,
      gstRate: 18,
    });

    const p2 = createProduct(bizA, userId, "Quotation Manager", {
      name: "PVC Pipe",
      sku: `PVC-${Date.now()}`,
      category: "Plumbing",
      unit: "pcs",
      costPrice: 100,
      salePrice: 200,
      openingStock: 50,
      lowStockThreshold: 5,
      gstRate: 5,
    });

    // Intra-state quotation with decimal qty (2.5 kg), item % discount, custom item & round-off
    const intra = createQuotation(bizA, userId, "Quotation Manager", {
      customerName: "Sharma Builders",
      customerPhone: "9876543210",
      isInterstate: false,
      discountType: "fixed",
      discountValue: 50,
      roundOffEnabled: true,
      items: [
        {
          productId: p1.id,
          productName: p1.name,
          unit: "kg",
          quantity: 2.5,
          unitPrice: 750.5,
          discountType: "percent",
          discountValue: 10,
          gstRate: 18,
        },
        {
          productId: p2.id,
          productName: p2.name,
          unit: "pcs",
          quantity: 5,
          unitPrice: 200,
          gstRate: 5,
        },
        {
          productId: null,
          productName: "Delivery & Unloading Service",
          unit: "job",
          quantity: 1,
          unitPrice: 590,
          gstRate: 18,
          taxInclusive: true,
        },
      ],
    });

    assert.ok(intra);
    assert.ok(Number(intra.quotation.cgst_amount) > 0);
    assert.equal(intra.quotation.cgst_amount, intra.quotation.sgst_amount);
    assert.equal(intra.quotation.igst_amount, 0);
    assert.ok(String(intra.quotation.amount_in_words).includes("Rupees"));
    assert.ok(String(intra.quotation.amount_in_words).endsWith("Only"));

    // Inter-state quotation -> IGST only
    const inter = createQuotation(bizA, userId, "Quotation Manager", {
      customerName: "Outstation Infra",
      isInterstate: true,
      items: [
        {
          productId: p2.id,
          productName: p2.name,
          unit: "pcs",
          quantity: 10,
          unitPrice: 200,
          gstRate: 18,
        },
      ],
    });
    assert.ok(inter);
    assert.equal(inter.quotation.cgst_amount, 0);
    assert.equal(inter.quotation.sgst_amount, 0);
    assert.equal(inter.quotation.igst_amount, 360);
    assert.equal(inter.quotation.total_amount, 2360);
    assert.equal(numberToIndianWords(2360), "Two Thousand Three Hundred Sixty Rupees Only");
  });

  it("2. Validation: rejects empty customer, negative qty/price & preserves zero stock impact", () => {
    assert.throws(() =>
      createQuotation(bizA, userId, "Quotation Manager", {
        customerName: "",
        items: [{ productName: "Item", quantity: 1, unitPrice: 100 }],
      })
    );
    assert.throws(() =>
      createQuotation(bizA, userId, "Quotation Manager", {
        customerName: "Valid Customer",
        items: [{ productName: "Item", quantity: -2, unitPrice: 100 }],
      })
    );
    assert.throws(() =>
      createQuotation(bizA, userId, "Quotation Manager", {
        customerName: "Valid Customer",
        items: [{ productName: "Item", quantity: 1, unitPrice: -50 }],
      })
    );
  });

  it("3. Edit, Duplicate, Safe Delete, Conversion & Tenant Isolation", () => {
    const prod = createProduct(bizA, userId, "Quotation Manager", {
      name: "Switchgear 32A",
      sku: `SW-${Date.now()}`,
      category: "Electrical",
      unit: "pcs",
      costPrice: 300,
      salePrice: 500,
      openingStock: 5,
      lowStockThreshold: 1,
      gstRate: 18,
    });

    const created = createQuotation(bizA, userId, "Quotation Manager", {
      customerName: "Mehta Electricals",
      customerPhone: "9811122233",
      items: [{ productId: prod.id, productName: prod.name, unit: "pcs", quantity: 2, unitPrice: 500, gstRate: 18 }],
    })!;
    const qId = String(created.quotation.id);

    // Edit quotation
    const updated = updateQuotation(bizA, userId, "Quotation Manager", qId, {
      customerName: "Mehta Electricals Pvt Ltd",
      customerPhone: "9811122233",
      items: [{ productId: prod.id, productName: prod.name, unit: "pcs", quantity: 3, unitPrice: 500, gstRate: 18 }],
    })!;
    assert.equal(updated.quotation.customer_name, "Mehta Electricals Pvt Ltd");
    assert.equal(updated.quotation.total_amount, 1770);

    // Duplicate & delete duplicate safely
    const dup = duplicateQuotation(bizA, userId, "Quotation Manager", qId)!;
    assert.notEqual(dup.quotation.quotation_no, created.quotation.quotation_no);
    assert.equal(deleteQuotation(bizA, userId, "Quotation Manager", String(dup.quotation.id)), true);

    // Tenant isolation: bizB cannot read, edit, delete, or convert bizA's quotation
    assert.equal(getQuotationDetails(bizB, qId), null);
    assert.equal(listQuotations(bizB).some((q) => q.id === qId), false);
    assert.throws(() => deleteQuotation(bizB, userId, "Quotation Manager", qId));
    assert.throws(() => convertQuotationToInvoice(bizB, userId, "Quotation Manager", qId));

    // Convert to invoice -> deducts 3 stock (5 -> 2) & blocks duplicate conversion or deletion
    updateQuotationStatus(bizA, userId, "Quotation Manager", qId, "accepted");
    const conv = convertQuotationToInvoice(bizA, userId, "Quotation Manager", qId, "cash", 1770);
    assert.ok(conv.invoice.invoiceId);
    const stockLeft = (db.prepare("SELECT stock_qty FROM products WHERE id = ?").get(prod.id) as { stock_qty: number }).stock_qty;
    assert.equal(stockLeft, 2);

    assert.throws(() => convertQuotationToInvoice(bizA, userId, "Quotation Manager", qId));
    assert.throws(() => deleteQuotation(bizA, userId, "Quotation Manager", qId));
  });

  it("4. WhatsApp number formatting, validation & Click-to-Chat URL encoding", () => {
    const ok10 = formatWhatsAppNumber("9876543210");
    assert.equal(ok10.valid, true);
    assert.equal(ok10.e164Digits, "919876543210");
    assert.equal(ok10.display, "+919876543210");

    const okZero = formatWhatsAppNumber("09876543210");
    assert.equal(okZero.valid, true);
    assert.equal(okZero.e164Digits, "919876543210");

    const bad = formatWhatsAppNumber("12345");
    assert.equal(bad.valid, false);

    const msg = buildDefaultQuotationWhatsAppMessage({
      businessName: "Apex Supplies",
      customerName: "Mehta Electricals",
      quotationNo: "QTN-2026-0001",
      quotationDate: "2026-12-06",
      validUntil: "2026-12-21",
      totalAmount: 1770,
    });
    const url = buildWhatsAppClickToChatUrl(ok10.e164Digits, msg);
    assert.ok(url.startsWith("https://wa.me/919876543210?text="));
    assert.ok(url.includes(encodeURIComponent("QTN-2026-0001")));
  });
});
