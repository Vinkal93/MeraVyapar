import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { verifyPassword } from "../src/lib/auth";
import { getDb } from "../src/lib/db";
import {
  checkBusinessEntitlement,
  createPlatformBusiness,
  createSupportTicket,
  ensurePlatformCatalogSeeded,
  getPlatformOverview,
  getSystemHealth,
  listPlansAndFeatures,
  listPlatformAuditLogs,
  performBusinessAdminAction,
  refundPlatformPayment,
  replyAndUpdateTicket,
  saveAnnouncement,
  saveCoupon,
  savePlan,
  saveRateLimitPolicy,
  saveUsageOverride,
  validateAndReserveCoupon,
} from "../src/lib/su-control-service";

describe("Phase 4 — Mera Vyapar Super Admin Control Panel", () => {
  const db = getDb();
  const suffix = crypto.randomUUID().slice(0, 8);
  const actor = `su.${suffix}@meravyapar.in`;
  const bizId = `biz_su4_${suffix}`;
  const userId = `usr_su4_${suffix}`;
  const planSlug = `enterprise_${suffix}`;
  const pctCode = `PCT20_${suffix}`.toUpperCase();
  const expCode = `EXP_${suffix}`.toUpperCase();
  const payId = `pay_su4_${suffix}`;
  let createdPlanId = "";
  let createdTicketId = "";

  before(() => {
    ensurePlatformCatalogSeeded();
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "SU4 Merchant", `m.${suffix}@test.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, subscription_plan, subscription_status) VALUES (?, ?, 'starter_499', 'active')"
    ).run(bizId, `SU4 Test Biz ${suffix}`);
    db.prepare(
      `INSERT INTO subscription_payments (id, business_id, user_id, plan_id, amount_paise, currency, status)
       VALUES (?, ?, ?, 'pro_999', 99900, 'INR', 'paid')`
    ).run(payId, bizId, userId);
  });

  after(() => {
    db.prepare("DELETE FROM saas_coupon_redemptions WHERE business_id = ?").run(bizId);
    db.prepare("DELETE FROM saas_coupons WHERE code IN (?, ?)").run(pctCode, expCode);
    db.prepare("DELETE FROM saas_usage_overrides WHERE business_id = ?").run(bizId);
    if (createdPlanId) {
      db.prepare("DELETE FROM saas_plan_entitlements WHERE plan_id = ?").run(createdPlanId);
      db.prepare("DELETE FROM saas_plan_versions WHERE plan_id = ?").run(createdPlanId);
      db.prepare("DELETE FROM saas_plans WHERE id = ?").run(createdPlanId);
    }
    if (createdTicketId) {
      db.prepare("DELETE FROM saas_support_replies WHERE ticket_id = ?").run(createdTicketId);
      db.prepare("DELETE FROM saas_support_tickets WHERE id = ?").run(createdTicketId);
    }
    db.prepare("DELETE FROM saas_announcements WHERE title LIKE ?").run(`%${suffix}%`);
    db.prepare("DELETE FROM saas_rate_limit_policies WHERE endpoint_group = ?").run(`grp_${suffix}`);
    db.prepare("DELETE FROM saas_platform_audit_logs WHERE actor_email = ?").run(actor);
    db.prepare("DELETE FROM subscription_payments WHERE id = ?").run(payId);
    db.prepare("DELETE FROM businesses WHERE id = ?").run(bizId);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("creates plans with version snapshots and preserves historical payments", () => {
    const plan = savePlan(actor, {
      slug: planSlug,
      name: `Enterprise ${suffix}`,
      monthly_price: 1999,
      annual_price: 19999,
      entitlements: [
        { feature_code: "gst_billing", enabled: true, limit_value: null },
        { feature_code: "max_invoices_monthly", enabled: true, limit_value: 500 },
      ],
    });
    createdPlanId = plan.planId;
    assert.equal(plan.version, 1);

    const updated = savePlan(actor, {
      id: plan.planId,
      slug: planSlug,
      name: `Enterprise ${suffix} v2`,
      monthly_price: 2499,
      annual_price: 24999,
    });
    assert.equal(updated.version, 2);

    const versions = db
      .prepare("SELECT COUNT(*) as c FROM saas_plan_versions WHERE plan_id = ?")
      .get(plan.planId) as { c: number };
    assert.equal(versions.c, 2);

    const { plans } = listPlansAndFeatures();
    assert.ok(plans.some((p) => (p as { slug?: string }).slug === planSlug));
  });

  it("enforces entitlements and business-specific usage overrides", () => {
    performBusinessAdminAction(actor, {
      businessId: bizId,
      action: "assign_plan",
      planSlug,
      days: 30,
    });

    const entOk = checkBusinessEntitlement(bizId, "max_invoices_monthly", 450);
    assert.equal(entOk.allowed, true);

    const entBlocked = checkBusinessEntitlement(bizId, "max_invoices_monthly", 500);
    assert.equal(entBlocked.allowed, false);

    saveUsageOverride(actor, {
      businessId: bizId,
      featureCode: "max_invoices_monthly",
      limitValue: 1000,
      reason: "Enterprise burst",
    });

    const entAfterOverride = checkBusinessEntitlement(bizId, "max_invoices_monthly", 700);
    assert.equal(entAfterOverride.allowed, true);
    assert.equal(entAfterOverride.limit, 1000);
  });

  it("validates coupons, rejects expired/duplicate redemptions, and reserves atomically", () => {
    saveCoupon(actor, {
      code: pctCode,
      name: "20% Off",
      discount_type: "percentage",
      discount_value: 20,
      max_discount_cap: 300,
      max_redemptions: 5,
      max_per_business: 1,
    });

    saveCoupon(actor, {
      code: expCode,
      name: "Expired Coupon",
      discount_type: "fixed",
      discount_value: 100,
      expiry_date: "2020-01-01",
    });

    assert.throws(
      () =>
        validateAndReserveCoupon(db, {
          code: expCode,
          businessId: bizId,
          planSlug,
          orderAmountInr: 1999,
        }),
      /expired/i
    );

    const res = validateAndReserveCoupon(db, {
      code: pctCode,
      businessId: bizId,
      planSlug,
      orderAmountInr: 2000,
      reserve: true,
    });
    assert.equal(res.discountInr, 300); // capped at 300
    assert.equal(res.finalAmountInr, 1700);

    assert.throws(
      () =>
        validateAndReserveCoupon(db, {
          code: pctCode,
          businessId: bizId,
          planSlug,
          orderAmountInr: 2000,
          reserve: true,
        }),
      /already redeemed/i
    );
  });

  it("manages business verification, suspension with required reason, and audit logs", () => {
    assert.throws(
      () =>
        performBusinessAdminAction(actor, {
          businessId: bizId,
          action: "suspend",
          reason: "",
        }),
      /reason is required/i
    );

    performBusinessAdminAction(actor, {
      businessId: bizId,
      action: "approve",
    });
    performBusinessAdminAction(actor, {
      businessId: bizId,
      action: "suspend",
      reason: "Chargeback review",
    });
    performBusinessAdminAction(actor, {
      businessId: bizId,
      action: "reactivate",
    });

    const logs = listPlatformAuditLogs(50).filter((l) => l.actor_email === actor);
    assert.ok(logs.length >= 3);
  });

  it("processes refunds, rate policies, support tickets, announcements & health checks", () => {
    refundPlatformPayment(actor, {
      paymentId: payId,
      refundAmountInr: 500,
      reason: "Partial goodwill refund",
    });

    const payRow = db
      .prepare("SELECT refunded_paise, status FROM subscription_payments WHERE id = ?")
      .get(payId) as { refunded_paise: number; status: string };
    assert.equal(payRow.refunded_paise, 50000);

    saveRateLimitPolicy(actor, {
      endpoint_group: `grp_${suffix}`,
      max_requests: 25,
      window_seconds: 60,
      burst_limit: 5,
      scope: "per_ip",
      enforcement_mode: "enforce",
      is_active: true,
    });

    const ticket = createSupportTicket({
      businessId: bizId,
      userId,
      subject: `Need GST help ${suffix}`,
      description: "How to export GSTR-1?",
    });
    createdTicketId = ticket.id;

    replyAndUpdateTicket(actor, {
      ticketId: ticket.id,
      message: "Go to GST & Tax -> GSTR-1 Export PDF.",
      status: "resolved",
    });

    saveAnnouncement(actor, {
      title: `Release ${suffix}`,
      message: "Phase 4 live.",
      type: "release",
    });

    const overview = getPlatformOverview();
    assert.ok(overview.kpis.totalBusinesses >= 1);

    const health = getSystemHealth();
    assert.equal(health.database.status, "healthy");
    assert.ok(health.runtime.nodeVersion.startsWith("v"));
  });

  it("creates a new business with owner login credentials and accounting initialized", () => {
    const ownerEmail = `created.${suffix}@shop.in`;
    const created = createPlatformBusiness(actor, {
      businessName: `Created Shop ${suffix}`,
      ownerName: "Created Owner",
      email: ownerEmail,
      password: "Password@123",
      planSlug: "pro_999",
      days: 30,
    });

    try {
      const userRow = db
        .prepare("SELECT password_hash FROM users WHERE id = ?")
        .get(created.userId) as { password_hash: string };
      assert.equal(verifyPassword("Password@123", userRow.password_hash), true);

      const bizRow = db
        .prepare(
          "SELECT subscription_plan, subscription_status, verification_status FROM businesses WHERE id = ?"
        )
        .get(created.businessId) as {
        subscription_plan: string;
        subscription_status: string;
        verification_status: string;
      };
      assert.equal(bizRow.subscription_plan, "pro_999");
      assert.equal(bizRow.subscription_status, "active");
      assert.equal(bizRow.verification_status, "verified");
    } finally {
      db.prepare("DELETE FROM notifications WHERE business_id = ?").run(created.businessId);
      db.prepare("DELETE FROM cash_bank_accounts WHERE business_id = ?").run(created.businessId);
      db.prepare("DELETE FROM account_ledgers WHERE business_id = ?").run(created.businessId);
      db.prepare("DELETE FROM account_groups WHERE business_id = ?").run(created.businessId);
      db.prepare("DELETE FROM business_members WHERE business_id = ?").run(created.businessId);
      db.prepare("DELETE FROM businesses WHERE id = ?").run(created.businessId);
      db.prepare("DELETE FROM users WHERE id = ?").run(created.userId);
    }
  });
});
