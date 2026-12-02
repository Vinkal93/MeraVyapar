import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getDb } from "./db";
import {
  type BusinessRole,
  type Permission,
  hasPermission,
} from "./permissions";

export const SESSION_COOKIE_NAME = "mv_session";
const SESSION_DAYS = 7;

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

  cookieStore.set(SESSION_COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttps,
    ...(rememberMe ? { maxAge: 30 * 24 * 60 * 60 } : { maxAge: SESSION_DAYS * 24 * 60 * 60 }),
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (sessionId) {
    const db = getDb();
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionContext(): Promise<SessionContext | null> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionId) return null;

  const db = getDb();
  const row = db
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

  if (!row) return null;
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
