import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import {
  createCustomer,
  getCustomerDetail,
  getCustomers,
  getCustomerStatement,
  recordCustomerPayment,
  updateCustomer,
} from "../src/lib/customer-service";
import { getDb } from "../src/lib/db";
import { createProduct } from "../src/lib/inventory-service";
import { hasPermission } from "../src/lib/permissions";
import {
  createSalesInvoice,
  getInvoiceDetails,
  processSalesReturn,
} from "../src/lib/sales-service";

describe("Mera Vyapar Customer Management, Ledger & Credit", () => {
  const db = getDb();
  const bizA = `biz_cust_a_${crypto.randomUUID()}`;
  const bizB = `biz_cust_b_${crypto.randomUUID()}`;
  const userId = `usr_cust_${crypto.randomUUID()}`;
  let custId = "";
  let prodId = "";
  let invId = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Cust Tester", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, plan, round_off_enabled, block_on_credit_limit) VALUES (?, ?, 'free', 0, 1)"
    ).run(bizA, "Cust Test Mart");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizB, "Other Biz");

    prodId = createProduct(bizA, userId, "Cust Tester", {
      name: "Cust Item",
      sku: "CI-1",
      salePrice: 500,
      costPrice: 300,
      gstRate: 0,
      openingStock: 50,
    }).id;
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Creates customer with auto-generated code, searches by mobile/name, and blocks duplicate phone", () => {
    const c = createCustomer(bizA, userId, "Cust Tester", {
      name: "Vikram Patel",
      phone: "+91 98111 99000",
      email: "vikram@example.in",
      creditLimit: 1000,
      creditPeriodDays: 15,
    });
    custId = c.id;
    assert.ok(c.customerCode.startsWith("CUST-"));

    const byMobile = getCustomers(bizA, { q: "99000" });
    assert.equal(byMobile.total, 1);

    assert.throws(
      () =>
        createCustomer(bizA, userId, "Cust Tester", {
          name: "Duplicate Phone",
          phone: "+91 98111 99000",
        }),
      /already exists/
    );
  });

  it("Creates credit sale, enforces credit limit, and keeps historical snapshot immutable on edit", () => {
    const sale = createSalesInvoice(
      bizA,
      userId,
      "Cust Tester",
      {
        customerId: custId,
        items: [{ productId: prodId, name: "Cust Item", quantity: 1, unitPrice: 500 }],
        amountReceived: 0,
        idempotencyKey: "cust-sale-1",
      },
      { canDiscount: true, canPriceOverride: true }
    );
    invId = sale.invoiceId;
    assert.equal(sale.balanceDue, 500);

    // Exceeding ₹1000 credit limit (500 existing + 1000 new = 1500) must block when block_on_credit_limit=1
    assert.throws(
      () =>
        createSalesInvoice(
          bizA,
          userId,
          "Cust Tester",
          {
            customerId: custId,
            items: [{ productId: prodId, name: "Cust Item", quantity: 2, unitPrice: 500 }],
            amountReceived: 0,
            idempotencyKey: "cust-sale-overlimit",
          },
          { canDiscount: true, canPriceOverride: true }
        ),
      /Credit limit exceeded/
    );

    // Edit customer name: historical invoice snapshot must retain original "Vikram Patel"
    updateCustomer(bizA, custId, { name: "Vikram Patel Updated" });
    const invSnap = getInvoiceDetails(bizA, invId);
    assert.equal(invSnap?.invoice.customer_name, "Vikram Patel");
  });

  it("Records partial, full, and advance payments & reconciles customer ledger and statement", () => {
    // Partial payment ₹200 against ₹500 invoice
    const p1 = recordCustomerPayment(bizA, userId, "Cust Tester", {
      customerId: custId,
      amount: 200,
      paymentMethod: "upi",
      allocations: [{ invoiceId: invId, amount: 200 }],
      idempotencyKey: "cpay-1",
    });
    assert.equal(p1.unallocatedAmount, 0);

    // Advance payment ₹500 (clears remaining ₹300 + leaves ₹200 unallocated advance)
    const p2 = recordCustomerPayment(bizA, userId, "Cust Tester", {
      customerId: custId,
      amount: 500,
      paymentMethod: "cash",
      allocations: [{ invoiceId: invId, amount: 300 }],
      idempotencyKey: "cpay-2",
    });
    assert.equal(p2.unallocatedAmount, 200);

    const detail = getCustomerDetail(bizA, custId);
    assert.equal(detail?.financialSummary.outstandingAmount, 0);
    assert.equal(detail?.financialSummary.advanceAmount, 200);

    const today = new Date().toISOString().slice(0, 10);
    const stmt = getCustomerStatement(bizA, custId, today, today);
    assert.equal(stmt?.closingBalance, -200);
  });

  it("Processes sales return and credits customer ledger", () => {
    const invDetail = getInvoiceDetails(bizA, invId);
    const itemId = String(invDetail?.items[0]?.id);
    const ret = processSalesReturn(bizA, userId, "Cust Tester", invId, {
      itemId,
      quantity: 1,
      condition: "sellable",
      reason: "Customer return",
    });
    assert.equal(ret.refundAmount, 500);
  });

  it("Enforces tenant isolation and RBAC permissions", () => {
    assert.equal(getCustomerDetail(bizB, custId), null);
    assert.equal(hasPermission("staff", "customers:manage"), false);
    assert.equal(hasPermission("cashier", "customers:manage"), true);
  });
});
