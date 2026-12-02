import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import {
  activateFreeTrial,
  completeRazorpayPayment,
  getSubscriptionState,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
} from "../src/lib/billing-service";

describe("Mera Vyapar Razorpay Subscription & 7-Day Free Trial", () => {
  const db = getDb();
  const suffix = crypto.randomUUID().slice(0, 8);
  const bizId = `biz_bill_${suffix}`;
  const userId = `usr_bill_${suffix}`;
  const userName = "Billing Tester";
  const testSecret = "rzp_test_secret_12345";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, userName, `bill.${suffix}@test.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name) VALUES (?, ?)"
    ).run(bizId, `Billing Test Biz ${suffix}`);
  });

  after(() => {
    db.prepare("DELETE FROM subscription_payments WHERE business_id = ?").run(bizId);
    db.prepare("DELETE FROM audit_logs WHERE business_id = ?").run(bizId);
    db.prepare("DELETE FROM businesses WHERE id = ?").run(bizId);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("enforces single-use 7-day free trial and detects expiry", () => {
    const initial = getSubscriptionState(bizId);
    assert.equal(initial.plan, "none");
    assert.equal(initial.status, "pending");
    assert.equal(initial.trialEligible, true);
    assert.equal(initial.needsPlanSelection, true);

    const trialing = activateFreeTrial(bizId, userId, userName);
    assert.equal(trialing.plan, "trial");
    assert.equal(trialing.status, "trialing");
    assert.equal(trialing.trialEligible, false);
    assert.equal(trialing.gstAllowed, true);
    assert.equal(trialing.needsPlanSelection, false);
    assert.ok(trialing.trialDaysRemaining >= 6 && trialing.trialDaysRemaining <= 7);

    // Single-use per business
    assert.throws(() => {
      activateFreeTrial(bizId, userId, userName);
    }, /already been used/i);

    // Simulate trial expiry
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    db.prepare("UPDATE businesses SET trial_ends_at = ? WHERE id = ?").run(pastIso, bizId);

    const expired = getSubscriptionState(bizId);
    assert.equal(expired.status, "expired");
    assert.equal(expired.isExpired, true);
    assert.equal(expired.needsPlanSelection, true);
  });

  it("verifies Razorpay HMAC-SHA256 signatures and activates ₹499 Starter vs ₹999 Pro plans", () => {
    const orderId = `order_${suffix}`;
    const paymentId = `pay_${suffix}`;
    const validSig = crypto
      .createHmac("sha256", testSecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    assert.equal(
      verifyRazorpaySignature({ orderId, paymentId, signature: validSig, secret: testSecret }),
      true
    );
    assert.equal(
      verifyRazorpaySignature({ orderId, paymentId, signature: "bad_sig", secret: testSecret }),
      false
    );

    assert.throws(() => {
      completeRazorpayPayment(
        bizId,
        userId,
        userName,
        {
          planId: "starter_499",
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: "tampered_signature",
        },
        testSecret
      );
    }, /Invalid Razorpay payment signature/i);

    // Activate ₹499 Starter (Without GST)
    const starter = completeRazorpayPayment(
      bizId,
      userId,
      userName,
      {
        planId: "starter_499",
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      },
      testSecret
    );
    assert.equal(starter.plan, "starter_499");
    assert.equal(starter.status, "active");
    assert.equal(starter.gstAllowed, false);
    assert.equal(starter.needsPlanSelection, false);

    // Upgrade to ₹999 Pro (With GST)
    const orderId2 = `order2_${suffix}`;
    const paymentId2 = `pay2_${suffix}`;
    const validSig2 = crypto
      .createHmac("sha256", testSecret)
      .update(`${orderId2}|${paymentId2}`)
      .digest("hex");

    const pro = completeRazorpayPayment(
      bizId,
      userId,
      userName,
      {
        planId: "pro_999",
        razorpay_order_id: orderId2,
        razorpay_payment_id: paymentId2,
        razorpay_signature: validSig2,
      },
      testSecret
    );
    assert.equal(pro.plan, "pro_999");
    assert.equal(pro.status, "active");
    assert.equal(pro.gstAllowed, true);

    // Webhook signature verification
    const payload = JSON.stringify({ event: "payment.captured" });
    const whSig = crypto
      .createHmac("sha256", testSecret)
      .update(payload)
      .digest("hex");
    assert.equal(verifyRazorpayWebhookSignature(payload, whSig, testSecret), true);
    assert.equal(verifyRazorpayWebhookSignature(payload, "wrong", testSecret), false);
  });
});
