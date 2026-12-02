import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { initializeBusinessAccounting } from "./accounting-engine";
import { getDb } from "./db";
import {
  type BusinessRole,
  type Permission,
  hasPermission,
} from "./permissions";

export const SESSION_COOKIE_NAME = "mv_session";
const SESSION_DAYS = 7;

function getSessionSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.RAZORPAY_KEY_SECRET ||
    "mv_session_hmac_fallback_secret_2026"
  );
}

interface SignedSessionPayload {
  sid: string;
  uid: string;
  un: string;
  ue: string;
  bid: string;
  bn: string;
  role: BusinessRole;
  cur: string;
  exp: number;
}

function signSessionToken(payload: SignedSessionPayload): string {
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(b64)
    .digest("base64url");
  return `${payload.sid}.${b64}.${sig}`;
}

function verifySignedSessionToken(rawCookie: string): SignedSessionPayload | null {
  const parts = rawCookie.split(".");
  if (parts.length !== 3) return null;
  const [sid, b64, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(b64)
    .digest("base64url");
  const bufA = Buffer.from(sig, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(b64, "base64url").toString("utf8")
    ) as SignedSessionPayload;
    if (!parsed || parsed.sid !== sid || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface BusinessSummaryInfo {
  id: string;
  name: string;
  gstin: string | null;
  plan: string;
  currency: string;
  allow_negative_stock: number;
  subscription_plan: string;
  subscription_status: string;
  trial_ends_at: string | null;
  plan_expires_at: string | null;
  role: BusinessRole;
}

export interface SessionContext {
  sessionId: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
  activeBusiness: BusinessSummaryInfo;
  businesses: BusinessSummaryInfo[];
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createSession(userId: string, activeBusinessId: string): string {
  const db = getDb();
  const sessionId = `ses_${crypto.randomUUID()}`;
  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  db.prepare(
    "INSERT INTO sessions (id, user_id, active_business_id, expires_at) VALUES (?, ?, ?, ?)"
  ).run(sessionId, userId, activeBusinessId, expiresAt);

  return sessionId;
}

export async function setSessionCookie(sessionId: string, rememberMe = true) {
  const cookieStore = await cookies();
  const h = await headers();
  const proto = h.get("x-forwarded-proto") || "";
  const origin = h.get("origin") || h.get("referer") || "";
  const isHttps = proto === "https" || origin.startsWith("https://");
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 : SESSION_DAYS * 24 * 60 * 60;

  let cookieValue = sessionId;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.id as sid, s.user_id as uid, u.name as un, u.email as ue,
              s.active_business_id as bid, b.name as bn,
              COALESCE(b.currency, 'INR') as cur,
              COALESCE(m.role, 'owner') as role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN businesses b ON b.id = s.active_business_id
       LEFT JOIN business_members m ON m.business_id = b.id AND m.user_id = u.id
       WHERE s.id = ?`
    )
    .get(sessionId) as
    | {
        sid: string;
        uid: string;
        un: string;
        ue: string;
        bid: string;
        bn: string;
        cur: string;
        role: BusinessRole;
      }
    | undefined;

  if (row) {
    cookieValue = signSessionToken({
      ...row,
      exp: Date.now() + maxAge * 1000,
    });
  }

  cookieStore.set(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttps,
    maxAge,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const sessionId = raw?.split(".")[0];
  if (sessionId) {
    const db = getDb();
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionContext(): Promise<SessionContext | null> {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawCookie) return null;

  const sessionId = rawCookie.split(".")[0];
  const db = getDb();
  let row = db
    .prepare(
      `SELECT s.id as session_id, s.active_business_id, s.expires_at,
              u.id as user_id, u.name as user_name, u.email as user_email
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`
    )
    .get(sessionId) as
    | {
        session_id: string;
        active_business_id: string;
        expires_at: string;
        user_id: string;
        user_name: string;
        user_email: string;
      }
    | undefined;

  if (!row) {
    const verified = verifySignedSessionToken(rawCookie);
    if (!verified) return null;

    // Cross-container sync for Vercel Serverless ephemeral SQLite
    db.prepare(
      "INSERT OR IGNORE INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(verified.uid, verified.un, verified.ue, "synced_session");
    db.prepare(
      "INSERT OR IGNORE INTO businesses (id, name, currency) VALUES (?, ?, ?)"
    ).run(verified.bid, verified.bn, verified.cur || "INR");
    db.prepare(
      "INSERT OR IGNORE INTO business_members (id, business_id, user_id, role, is_active) VALUES (?, ?, ?, ?, 1)"
    ).run(`mem_${verified.uid}_${verified.bid}`, verified.bid, verified.uid, verified.role || "owner");
    initializeBusinessAccounting(db, verified.bid);
    const expIso = new Date(verified.exp).toISOString();
    db.prepare(
      "INSERT OR IGNORE INTO sessions (id, user_id, active_business_id, expires_at) VALUES (?, ?, ?, ?)"
    ).run(verified.sid, verified.uid, verified.bid, expIso);

    row = {
      session_id: verified.sid,
      active_business_id: verified.bid,
      expires_at: expIso,
      user_id: verified.uid,
      user_name: verified.un,
      user_email: verified.ue,
    };
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
    return null;
  }

  const memberships = db
    .prepare(
      `SELECT b.id, b.name, b.gstin, b.plan,
              COALESCE(b.currency, 'INR') as currency,
              COALESCE(b.allow_negative_stock, 0) as allow_negative_stock,
              COALESCE(b.subscription_plan, 'none') as subscription_plan,
              COALESCE(b.subscription_status, 'pending') as subscription_status,
              b.trial_ends_at,
              b.plan_expires_at,
              m.role
       FROM business_members m
       JOIN businesses b ON b.id = m.business_id
       WHERE m.user_id = ? AND COALESCE(m.is_active, 1) = 1
       ORDER BY b.created_at ASC`
    )
    .all(row.user_id) as Array<{
    id: string;
    name: string;
    gstin: string | null;
    plan: string;
    currency: string;
    allow_negative_stock: number;
    subscription_plan: string;
    subscription_status: string;
    trial_ends_at: string | null;
    plan_expires_at: string | null;
    role: BusinessRole;
  }>;

  if (memberships.length === 0) return null;

  const businesses = memberships.map((b) => ({ ...b }));
  const activeBusiness =
    businesses.find((b) => b.id === row.active_business_id) ?? businesses[0];

  return {
    sessionId: row.session_id,
    user: {
      id: row.user_id,
      name: row.user_name,
      email: row.user_email,
    },
    activeBusiness,
    businesses,
  };
}

export async function requireSession(): Promise<SessionContext> {
  await connection();
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

export function assertPermission(
  ctx: SessionContext,
  permission: Permission
): boolean {
  return hasPermission(ctx.activeBusiness.role, permission);
}
