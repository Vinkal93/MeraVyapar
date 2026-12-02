import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";
import { hasPermission } from "../src/lib/permissions";
import { createProduct } from "../src/lib/inventory-service";
import { createSalesInvoice } from "../src/lib/sales-service";
import {
  changeUserPassword,
  createBusinessBackupExport,
  getBusinessPreferences,
  getBusinessProfile,
  getNotificationProviderStatus,
  getSubscriptionAndUsage,
  getUserPreferences,
  inviteOrUpdateStaff,
  listActiveSessions,
  listBackups,
  revokeOtherSessions,
  updateBusinessPreferences,
  updateBusinessProfile,
  updateUserPreferences,
} from "../src/lib/settings-service";

describe("Mera Vyapar Settings & Preferences Module", () => {
  const db = getDb();
  const bizA = `biz_set_a_${crypto.randomUUID()}`;
  const bizB = `biz_set_b_${crypto.randomUUID()}`;
  const userId = `usr_set_${crypto.randomUUID()}`;
  const sess1 = `sess_1_${crypto.randomUUID()}`;
  const sess2 = `sess_2_${crypto.randomUUID()}`;
  let prodId = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Settings Owner", `${userId}@example.in`, hashPassword("OldPass123!"));

    db.prepare(
      "INSERT INTO businesses (id, name, plan, round_off_enabled) VALUES (?, ?, 'free', 0)"
    ).run(bizA, "Settings Mart");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizB, "Isolated Settings Biz");

    db.prepare(
      "INSERT INTO business_members (id, business_id, user_id, role) VALUES (?, ?, ?, 'owner')"
    ).run(`mem_${crypto.randomUUID()}`, bizA, userId);

    db.prepare(
      "INSERT INTO sessions (id, user_id, active_business_id, expires_at) VALUES (?, ?, ?, datetime('now', '+7 days'))"
    ).run(sess1, userId, bizA);
    db.prepare(
      "INSERT INTO sessions (id, user_id, active_business_id, expires_at) VALUES (?, ?, ?, datetime('now', '+7 days'))"
    ).run(sess2, userId, bizA);

    prodId = createProduct(bizA, userId, "Settings Owner", {
      name: "Settings Item",
      sku: "SET-1",
      salePrice: 100,
      costPrice: 60,
      gstRate: 18,
      openingStock: 20,
    }).id;
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Saves and reloads Business Profile with field validation", () => {
    assert.throws(
      () =>
        updateBusinessProfile(bizA, userId, "Settings Owner", "owner", {
          pincode: "123",
        }),
      /PIN code must be 6 digits/
    );

    const updated = updateBusinessProfile(bizA, userId, "Settings Owner", "owner", {
      name: "Settings Mart Updated",
      city: "Jaipur",
      state: "Rajasthan",
      pincode: "302001",
      email: "owner@settingsmart.in",
    });
    assert.equal(updated.name, "Settings Mart Updated");
    assert.equal(updated.pincode, "302001");

    const reloaded = getBusinessProfile(bizA);
    assert.equal(reloaded.city, "Jaipur");
  });

  it("Masks bank account numbers, validates IFSC/UPI, and protects invoice sequence & valuation method", () => {
    assert.throws(
      () =>
        updateBusinessPreferences(bizA, userId, "Settings Owner", "owner", {
          ifsc: "BADIFSC",
        }),
      /Invalid IFSC/
    );

    const saved = updateBusinessPreferences(bizA, userId, "Settings Owner", "owner", {
      upi_id: "settingsmart@upi",
      bank_name: "State Bank of India",
      account_number: "123456789012",
      ifsc: "SBIN0001234",
      invoice_prefix: "SM",
      next_invoice_seq: 1010,
    });
    assert.equal(saved.account_number_masked, "••••••••9012");
    assert.equal(saved.account_number, "••••••••9012");

    // Issue a real invoice, then verify sequence cannot be lowered & valuation is locked
    createSalesInvoice(
      bizA,
      userId,
      "Settings Owner",
      {
        items: [{ productId: prodId, name: "Settings Item", quantity: 1, unitPrice: 100 }],
        paymentMethod: "cash",
        amountReceived: 118,
        idempotencyKey: "set-inv-1",
      },
      { canDiscount: true, canPriceOverride: true }
    );

    assert.throws(
      () =>
        updateBusinessPreferences(bizA, userId, "Settings Owner", "owner", {
          next_invoice_seq: 5,
        }),
      /Cannot decrease invoice sequence/
    );

    assert.throws(
      () =>
        updateBusinessPreferences(bizA, userId, "Settings Owner", "owner", {
          stock_valuation_method: "fifo",
        }),
      /cannot be changed after inventory movements/
    );
  });

  it("Enforces staff RBAC and prevents privilege escalation", () => {
    assert.throws(
      () =>
        inviteOrUpdateStaff(bizA, userId, "Settings Owner", "manager", {
          name: "Sneaky Admin",
          email: "sneaky@example.in",
          role: "admin",
        }),
      /higher than your own/
    );

    const list = inviteOrUpdateStaff(bizA, userId, "Settings Owner", "owner", {
      name: "Cashier One",
      email: "cashier1@settingsmart.in",
      role: "cashier",
    });
    assert.equal(list.length, 2);
    assert.equal(hasPermission("cashier", "settings:view"), false);
    assert.equal(hasPermission("manager", "settings:view"), true);
    assert.equal(hasPermission("manager", "settings:manage_staff"), false);
  });

  it("Verifies current password, revokes other sessions, and saves user appearance prefs", () => {
    assert.throws(
      () =>
        changeUserPassword(
          bizA,
          userId,
          "Settings Owner",
          "owner",
          "WrongPass",
          "NewPass123!"
        ),
      /Current password is incorrect/
    );

    changeUserPassword(
      bizA,
      userId,
      "Settings Owner",
      "owner",
      "OldPass123!",
      "NewPass123!"
    );

    const revoked = revokeOtherSessions(bizA, userId, "Settings Owner", "owner", sess1);
    assert.equal(revoked, 1);
    const remaining = listActiveSessions(userId, sess1);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].is_current, true);

    const up = updateUserPreferences(userId, { table_density: "compact" });
    assert.equal(up.table_density, "compact");
    assert.equal(getUserPreferences(userId).table_density, "compact");
  });

  it("Exports real JSON backup, reports honest provider/subscription status, and isolates tenants", () => {
    const backup = createBusinessBackupExport(bizA, userId, "Settings Owner", "owner");
    assert.ok(backup.counts.products >= 1);
    assert.equal(listBackups(bizA).length, 1);
    assert.equal(listBackups(bizB).length, 0);

    const notif = getNotificationProviderStatus();
    assert.equal(notif.in_app.configured, true);

    const sub = getSubscriptionAndUsage(bizA);
    assert.equal(sub.plan, "free");
    assert.ok(sub.usage.products >= 1);
    assert.equal(getBusinessPreferences(bizB).upi_id, null);
  });
});
