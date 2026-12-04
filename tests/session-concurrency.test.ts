import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import {
  buildSessionCookieOptions,
  getSessionSigningSecret,
  hashPassword,
  signSessionToken,
  verifySignedSessionToken,
} from "../src/lib/auth";
import { createProduct, getProductById } from "../src/lib/inventory-service";
import { createCustomer, recordCustomerPayment } from "../src/lib/customer-service";
import { createSalesInvoice, recordInvoicePayment } from "../src/lib/sales-service";

describe("Phase 13 — Production Session Security & Concurrency Integrity", () => {
  const db = getDb();
  const suffix = crypto.randomUUID().slice(0, 8);
  const bizId = `biz_p13_${suffix}`;
  const userId = `usr_p13_${suffix}`;

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "P13 Tester", `p13_${suffix}@test.in`, hashPassword("Secret@123"));
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'pro')"
    ).run(bizId, `P13 Biz ${suffix}`);
    db.prepare(
      "INSERT INTO business_members (id, business_id, user_id, role, is_active) VALUES (?, ?, ?, 'owner', 1)"
    ).run(`mem_p13_${suffix}`, bizId, userId);
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id = ?").run(bizId);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Objective A1/A2: Enforces SESSION_SECRET >= 32 chars in production and uses ephemeral secret in dev/test", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SESSION_SECRET;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.SESSION_SECRET;
      assert.throws(() => getSessionSigningSecret(), /SESSION_SECRET.*required/i);

      process.env.SESSION_SECRET = "short_secret";
      assert.throws(() => getSessionSigningSecret(), /SESSION_SECRET.*required/i);

      process.env.SESSION_SECRET = "a_very_strong_production_secret_at_least_32_chars";
      assert.equal(
        getSessionSigningSecret(),
        "a_very_strong_production_secret_at_least_32_chars"
      );

      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      delete process.env.SESSION_SECRET;
      const devSecret = getSessionSigningSecret();
      assert.ok(devSecret.length >= 64);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevSecret !== undefined) process.env.SESSION_SECRET = prevSecret;
      else delete process.env.SESSION_SECRET;
    }
  });

  it("Objective A3/A4: Rejects tampered, expired, or mismatched signed session tokens", () => {
    const valid = signSessionToken({
      sid: "ses_123",
      uid: userId,
      un: "P13 Tester",
      ue: `p13_${suffix}@test.in`,
      bid: bizId,
      bn: `P13 Biz ${suffix}`,
      role: "owner",
      cur: "INR",
      exp: Date.now() + 60_000,
    });
    assert.equal(verifySignedSessionToken(valid)?.sid, "ses_123");

    // Tamper payload
    const [sid, b64, sig] = valid.split(".");
    const tamperedB64 = Buffer.from(
      JSON.stringify({ sid, uid: "usr_evil", role: "owner", exp: Date.now() + 60_000 }),
      "utf8"
    ).toString("base64url");
    assert.equal(verifySignedSessionToken(`${sid}.${tamperedB64}.${sig}`), null);

    // Tamper signature
    assert.equal(verifySignedSessionToken(`${sid}.${b64}.tampered_sig`), null);

    // Expired token
    const expired = signSessionToken({
      sid: "ses_exp",
      uid: userId,
      un: "P13 Tester",
      ue: `p13_${suffix}@test.in`,
      bid: bizId,
      bn: `P13 Biz ${suffix}`,
      role: "owner",
      cur: "INR",
      exp: Date.now() - 1000,
    });
    assert.equal(verifySignedSessionToken(expired), null);
  });

  it("Objective A6: Sets HttpOnly, SameSite=lax, Path=/, and Secure in production", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      const prodOpts = buildSessionCookieOptions(false, 3600, "https://meravyapar.in");
      assert.equal(prodOpts.httpOnly, true);
      assert.equal(prodOpts.sameSite, "lax");
      assert.equal(prodOpts.path, "/");
      assert.equal(prodOpts.secure, true);
      assert.equal(prodOpts.maxAge, 3600);

      const localOpts = buildSessionCookieOptions(false, 3600, "http://localhost:3000");
      assert.equal(localOpts.secure, false);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    }
  });

  it("Objective D1: Rolls back entire multi-item sale atomically if second item has insufficient stock", () => {
    const p1 = createProduct(bizId, userId, "P13 Tester", {
      name: `Atomic Item 1 ${suffix}`,
      sku: `ATM1-${suffix}`,
      salePrice: 100,
      costPrice: 50,
      openingStock: 10,
    });
    const p2 = createProduct(bizId, userId, "P13 Tester", {
      name: `Atomic Item 2 ${suffix}`,
      sku: `ATM2-${suffix}`,
      salePrice: 200,
      costPrice: 100,
      openingStock: 2,
    });

    assert.throws(() => {
      createSalesInvoice(
        bizId,
        userId,
        "P13 Tester",
        {
          customerName: "Walk-in",
          items: [
            { productId: p1.id, name: `Atomic Item 1 ${suffix}`, quantity: 5, unitPrice: 100 },
            { productId: p2.id, name: `Atomic Item 2 ${suffix}`, quantity: 5, unitPrice: 200 }, // exceeds 2!
          ],
          paymentMethod: "cash",
          amountReceived: 1500,
        },
        { canDiscount: true, canPriceOverride: true }
      );
    }, /Insufficient stock/i);

    // First item's stock must remain untouched at 10!
    const p1After = getProductById(bizId, p1.id, true);
    assert.equal(p1After?.product.stock_qty, 10);
  });

  it("Objective D2: Concurrent/sequential stock deductions and payments preserve exact balances", async () => {
    const p = createProduct(bizId, userId, "P13 Tester", {
      name: `Concurrent Stock ${suffix}`,
      sku: `CONC-${suffix}`,
      salePrice: 100,
      costPrice: 50,
      openingStock: 10,
    });
    const cust = createCustomer(bizId, userId, "P13 Tester", {
      name: `Concurrent Cust ${suffix}`,
      phone: `99999${suffix.slice(0, 5)}`,
    });

    // Launch 4 sales of qty 3 each against stock of 10 -> at most 3 can succeed (9 sold, 1 remaining)
    const results = await Promise.allSettled(
      [1, 2, 3, 4].map((i) =>
        Promise.resolve().then(() =>
          createSalesInvoice(
            bizId,
            userId,
            "P13 Tester",
            {
              customerId: cust.id,
              customerName: `Concurrent Cust ${suffix}`,
              items: [{ productId: p.id, name: `Concurrent Stock ${suffix}`, quantity: 3, unitPrice: 100 }],
              paymentMethod: "cash",
              amountReceived: 0,
              idempotencyKey: `conc_sale_${i}_${suffix}`,
            },
            { canDiscount: true, canPriceOverride: true }
          )
        )
      )
    );

    const succeeded = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");
    assert.equal(succeeded.length, 3);
    assert.equal(failed.length, 1);

    const pAfter = getProductById(bizId, p.id, true);
    assert.equal(pAfter?.product.stock_qty, 1);

    // Record payment on first invoice and verify overpayment is rejected
    const firstInvId = (succeeded[0] as PromiseFulfilledResult<{ invoiceId: string }>).value.invoiceId;
    const invRow = db
      .prepare("SELECT total_amount FROM sales_invoices WHERE id = ? AND business_id = ?")
      .get(firstInvId, bizId) as { total_amount: number };

    recordInvoicePayment(bizId, userId, "P13 Tester", firstInvId, {
      amount: invRow.total_amount,
      paymentMethod: "upi",
      referenceNo: `UTR-${suffix}`,
    });

    assert.throws(() => {
      recordInvoicePayment(bizId, userId, "P13 Tester", firstInvId, {
        amount: 10,
        paymentMethod: "cash",
      });
    });

    // Customer payment idempotency
    const pay1 = recordCustomerPayment(bizId, userId, "P13 Tester", {
      customerId: cust.id,
      amount: 50,
      paymentMethod: "cash",
      idempotencyKey: `cust_pay_${suffix}`,
    });
    const pay2 = recordCustomerPayment(bizId, userId, "P13 Tester", {
      customerId: cust.id,
      amount: 50,
      paymentMethod: "cash",
      idempotencyKey: `cust_pay_${suffix}`,
    });
    assert.equal(pay1.paymentId, pay2.paymentId);
  });
});
