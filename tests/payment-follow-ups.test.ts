import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { initializeBusinessAccounting } from "../src/lib/accounting-engine";
import {
  addPaymentFollowUp,
  buildHindiEnglishReminderMessage,
  getCustomerFollowUpDetail,
  getPaymentFollowUpsDashboard,
  updateFollowUpReminder,
} from "../src/lib/follow-ups-service";
import { createProduct } from "../src/lib/inventory-service";
import { createSalesInvoice, recordInvoicePayment } from "../src/lib/sales-service";
import { formatWhatsAppNumber } from "../src/lib/whatsapp-util";

function isoOffset(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe("Mera Vyapar Advanced Customer Follow-up & Payment Reminder System", () => {
  const db = getDb();
  const bizA = `biz_pfu_a_${crypto.randomUUID()}`;
  const bizB = `biz_pfu_b_${crypto.randomUUID()}`;
  const userId = `usr_pfu_${crypto.randomUUID()}`;

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Follow-up Admin", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizA, "Kiran Traders");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizB, "Other Tenant");
    initializeBusinessAccounting(db, bizA);
    initializeBusinessAccounting(db, bizB);
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("1-8 & 11: Unpaid, Partial, Paid, Multi-Invoice Unique Customer Counting, Today/Yesterday/Overdue/Upcoming & Custom Date", () => {
    const prod = createProduct(bizA, userId, "Follow-up Admin", {
      name: "Steel Rod",
      sku: `SR-${Date.now()}`,
      category: "Steel",
      unit: "pcs",
      costPrice: 400,
      salePrice: 500,
      openingStock: 100,
      lowStockThreshold: 5,
      gstRate: 0,
    });

    const cToday = `cust_today_${crypto.randomUUID()}`;
    const cYesterday = `cust_yest_${crypto.randomUUID()}`;
    const cPaid = `cust_paid_${crypto.randomUUID()}`;
    db.prepare("INSERT INTO customers (id, business_id, name, phone, balance) VALUES (?, ?, ?, ?, 0)").run(cToday, bizA, "Ramesh Hardware", "9811111111");
    db.prepare("INSERT INTO customers (id, business_id, name, phone, balance) VALUES (?, ?, ?, ?, 0)").run(cYesterday, bizA, "Suresh Builders", null);
    db.prepare("INSERT INTO customers (id, business_id, name, phone, balance) VALUES (?, ?, ?, ?, 0)").run(cPaid, bizA, "Paid Customer", "9833333333");

    const today = isoOffset(0);
    const yesterday = isoOffset(-1);
    const fiveDaysAgo = isoOffset(-5);
    const nextWeek = isoOffset(7);

    // Customer 1 (Ramesh): 2 invoices (Today ₹1000 unpaid + Upcoming ₹2000 partial ₹500 -> ₹1500 remaining)
    createSalesInvoice(
      bizA, userId, "Follow-up Admin",
      {
        customerId: cToday, customerName: "Ramesh Hardware", customerPhone: "9811111111",
        dueDate: today, paymentMethod: "cash", amountReceived: 0,
        items: [{ productId: prod.id, name: prod.name, quantity: 2, unitPrice: 500, gstRate: 0 }],
      },
      { canDiscount: true, canPriceOverride: true }
    );
    const partSale = createSalesInvoice(
      bizA, userId, "Follow-up Admin",
      {
        customerId: cToday, customerName: "Ramesh Hardware", customerPhone: "9811111111",
        dueDate: nextWeek, paymentMethod: "cash", amountReceived: 500,
        items: [{ productId: prod.id, name: prod.name, quantity: 4, unitPrice: 500, gstRate: 0 }],
      },
      { canDiscount: true, canPriceOverride: true }
    );
    assert.equal(partSale.balanceDue, 1500);

    // Customer 2 (Suresh): Yesterday ₹1000 + 5 days overdue ₹1500
    createSalesInvoice(
      bizA, userId, "Follow-up Admin",
      {
        customerId: cYesterday, customerName: "Suresh Builders",
        dueDate: yesterday, paymentMethod: "cash", amountReceived: 0,
        items: [{ productId: prod.id, name: prod.name, quantity: 2, unitPrice: 500, gstRate: 0 }],
      },
      { canDiscount: true, canPriceOverride: true }
    );
    createSalesInvoice(
      bizA, userId, "Follow-up Admin",
      {
        customerId: cYesterday, customerName: "Suresh Builders",
        dueDate: fiveDaysAgo, paymentMethod: "cash", amountReceived: 0,
        items: [{ productId: prod.id, name: prod.name, quantity: 3, unitPrice: 500, gstRate: 0 }],
      },
      { canDiscount: true, canPriceOverride: true }
    );

    // Customer 3 (Paid Customer): Fully paid -> must NOT appear in dues
    const paidInv = createSalesInvoice(
      bizA, userId, "Follow-up Admin",
      {
        customerId: cPaid, customerName: "Paid Customer", customerPhone: "9833333333",
        dueDate: today, paymentMethod: "cash", amountReceived: 0,
        items: [{ productId: prod.id, name: prod.name, quantity: 1, unitPrice: 500, gstRate: 0 }],
      },
      { canDiscount: true, canPriceOverride: true }
    );
    recordInvoicePayment(bizA, userId, "Follow-up Admin", paidInv.invoiceId, {
      amount: 500,
      paymentMethod: "cash",
    });

    const dash = getPaymentFollowUpsDashboard(bizA, { referenceDate: today });
    assert.equal(dash.cards.totalOutstanding.amount, 5000); // 1000 + 1500 + 1000 + 1500
    assert.equal(dash.cards.totalOutstanding.customerCount, 2); // Unique customers = 2 (not 4!)
    assert.equal(dash.cards.totalOutstanding.invoiceCount, 4);

    assert.equal(dash.cards.dueToday.amount, 1000);
    assert.equal(dash.cards.dueToday.customerCount, 1);

    assert.equal(dash.cards.yesterdayPending.amount, 1000);
    assert.equal(dash.cards.yesterdayPending.customerCount, 1);

    assert.equal(dash.cards.overdue.amount, 2500); // yesterday 1000 + 5d ago 1500
    assert.equal(dash.cards.overdue.customerCount, 1);

    assert.equal(dash.cards.upcoming.amount, 1500);
    assert.equal(dash.cards.upcoming.customerCount, 1);

    // Custom date check
    const custom = getPaymentFollowUpsDashboard(bizA, { customDate: fiveDaysAgo, referenceDate: today });
    assert.equal(custom.customDateSummary?.amount, 1500);
    assert.equal(custom.customDateSummary?.customerCount, 1);
    assert.equal(custom.customDateSummary?.invoiceCount, 1);

    // Paid customer excluded
    assert.equal(dash.customers.some((c) => c.customerId === cPaid), false);
  });

  it("9, 10 & 12: Add Follow-up History, Idempotency, Reschedule, Complete, WhatsApp Missing Phone & Tenant Isolation", () => {
    const today = isoOffset(0);
    const dash = getPaymentFollowUpsDashboard(bizA, { referenceDate: today });
    const ramesh = dash.customers.find((c) => c.customerName === "Ramesh Hardware")!;
    const suresh = dash.customers.find((c) => c.customerName === "Suresh Builders")!;

    // Missing phone validation
    assert.equal(formatWhatsAppNumber(suresh.customerPhone || "").valid, false);
    assert.equal(formatWhatsAppNumber(ramesh.customerPhone || "").e164Digits, "919811111111");

    const msg = buildHindiEnglishReminderMessage({
      businessName: "Kiran Traders",
      customerName: ramesh.customerName,
      outstandingAmount: ramesh.totalOutstanding,
      dueDate: today,
    });
    assert.ok(msg.includes("Namaste Ramesh Hardware"));
    assert.ok(msg.includes("Kiran Traders"));

    // Add follow-up with idempotency key
    const f1 = addPaymentFollowUp(bizA, userId, "Follow-up Admin", {
      customerId: ramesh.customerId,
      followUpType: "call",
      message: "Promised payment tomorrow",
      followUpDate: today,
      nextFollowUpDate: today,
      status: "payment_promised",
      idempotencyKey: "dup-key-1",
    }) as { id: string };

    // Repeat with same idempotencyKey returns same record without duplicating
    const f1Dup = addPaymentFollowUp(bizA, userId, "Follow-up Admin", {
      customerId: ramesh.customerId,
      followUpType: "call",
      message: "Promised payment tomorrow",
      followUpDate: today,
      nextFollowUpDate: today,
      status: "payment_promised",
      idempotencyKey: "dup-key-1",
    }) as { id: string };
    assert.equal(f1.id, f1Dup.id);

    // Reschedule & Complete
    const nextDate = isoOffset(2);
    updateFollowUpReminder(bizA, userId, "Follow-up Admin", f1.id, "reschedule", nextDate);
    let detail = getCustomerFollowUpDetail(bizA, ramesh.customerId)!;
    assert.equal(detail.followUps[0].next_follow_up_date, nextDate);

    updateFollowUpReminder(bizA, userId, "Follow-up Admin", f1.id, "complete");
    detail = getCustomerFollowUpDetail(bizA, ramesh.customerId)!;
    assert.equal(detail.followUps[0].reminder_completed, 1);

    // Tenant isolation: bizB cannot see bizA's dues or customer follow-up details
    const bizBDash = getPaymentFollowUpsDashboard(bizB, { referenceDate: today });
    assert.equal(bizBDash.cards.totalOutstanding.amount, 0);
    assert.equal(getCustomerFollowUpDetail(bizB, ramesh.customerId), null);
    assert.throws(() => updateFollowUpReminder(bizB, userId, "Follow-up Admin", f1.id, "complete"));
  });
});
