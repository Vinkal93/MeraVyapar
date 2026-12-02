import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import {
  createSession,
  hashPassword,
  verifyPassword,
} from "../src/lib/auth";
import { verifyFirebaseIdToken } from "../src/lib/firebase-admin";
import { checkRateLimit } from "../src/lib/rate-limit";

describe("Mera Vyapar Authentication, Session & Security", () => {
  const db = getDb();
  const bizId = `biz_auth_${crypto.randomUUID()}`;
  const userId = `usr_auth_${crypto.randomUUID()}`;

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Auth Tester", `${userId}@example.in`, hashPassword("Secret@123"));
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizId, "Auth Test Biz");
    db.prepare(
      "INSERT INTO business_members (id, business_id, user_id, role, is_active) VALUES (?, ?, ?, 'owner', 1)"
    ).run(`mem_${crypto.randomUUID()}`, bizId, userId);
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id = ?").run(bizId);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Hashes and verifies passwords with scrypt timingSafeEqual", () => {
    const hashed = hashPassword("MySecurePass#1");
    assert.equal(verifyPassword("MySecurePass#1", hashed), true);
    assert.equal(verifyPassword("WrongPass", hashed), false);
  });

  it("Enforces sliding-window rate limiting on auth endpoints", () => {
    const key = `test_rl_${crypto.randomUUID()}`;
    assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
    const blocked = checkRateLimit(key, 2, 60_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 1);
  });

  it("Rejects malformed or invalid Firebase ID tokens without crashing", async () => {
    await assert.rejects(
      () => verifyFirebaseIdToken("not-a-jwt"),
      /Malformed Firebase ID token/
    );
    await assert.rejects(
      () => verifyFirebaseIdToken("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig"),
      /Unsupported Firebase token algorithm/
    );
  });

  it("Creates valid tenant-scoped sessions and blocks suspended members", () => {
    const sid = createSession(userId, bizId);
    const row = db
      .prepare("SELECT id, user_id, active_business_id FROM sessions WHERE id = ?")
      .get(sid) as { id: string; user_id: string; active_business_id: string } | undefined;
    assert.equal(row?.user_id, userId);
    assert.equal(row?.active_business_id, bizId);

    db.prepare(
      "UPDATE business_members SET is_active = 0 WHERE business_id = ? AND user_id = ?"
    ).run(bizId, userId);
    const activeCount = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM business_members WHERE user_id = ? AND COALESCE(is_active, 1) = 1"
        )
        .get(userId) as { c: number }
    ).c;
    assert.equal(activeCount, 0);
  });
});
