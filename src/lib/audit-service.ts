import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";

export type AuditModule =
  | "sales"
  | "purchase"
  | "inventory"
  | "payments"
  | "customers"
  | "suppliers"
  | "staff"
  | "security"
  | "settings";

const REDACTED_KEYS = new Set([
  "password",
  "password_hash",
  "token",
  "idtoken",
  "private_key",
  "bank_account_number",
  "secret",
]);

function sanitizeState(
  obj: Record<string, unknown> | null | undefined
): string | null {
  if (!obj) return null;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      clean[k] = "[REDACTED]";
    } else {
      clean[k] = v;
    }
  }
  return JSON.stringify(clean);
}

export function recordAuditEvent(
  db: DatabaseSync,
  params: {
    businessId: string;
    userId?: string | null;
    userName?: string | null;
    userRole?: string | null;
    module: AuditModule;
    actionType: string;
    entityType?: string;
    entityId?: string;
    transactionRef?: string;
    description: string;
    beforeState?: Record<string, unknown> | null;
    afterState?: Record<string, unknown> | null;
    metadata?: Record<string, unknown> | null;
    status?: "success" | "failed" | "denied";
    idempotencyKey?: string;
  }
): { id: string; idempotentSkip: boolean } {
  if (params.idempotencyKey) {
    const existing = db
      .prepare(
        "SELECT id FROM audit_logs WHERE business_id = ? AND idempotency_key = ? LIMIT 1"
      )
      .get(params.businessId, params.idempotencyKey) as { id: string } | undefined;
    if (existing) return { id: existing.id, idempotentSkip: true };
  }

  const id = `aud_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO audit_logs (
       id, business_id, user_id, user_name, user_role, module, action_type,
       entity_type, entity_id, transaction_ref, description,
       before_state, after_state, metadata, status, idempotency_key
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.businessId,
    params.userId ?? null,
    params.userName ?? null,
    params.userRole ?? null,
    params.module,
    params.actionType,
    params.entityType ?? null,
    params.entityId ?? null,
    params.transactionRef ?? null,
    params.description,
    sanitizeState(params.beforeState),
    sanitizeState(params.afterState),
    sanitizeState(params.metadata),
    params.status ?? "success",
    params.idempotencyKey ?? null
  );

  return { id, idempotentSkip: false };
}

export function getAuditSummary(businessId: string) {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  const row = db
    .prepare(
      `SELECT
         COUNT(*) as total_cnt,
         SUM(CASE WHEN date(created_at) = date(?) THEN 1 ELSE 0 END) as today_cnt,
         COUNT(DISTINCT user_id) as active_users,
         SUM(CASE WHEN module = 'security' THEN 1 ELSE 0 END) as security_cnt
       FROM audit_logs
       WHERE business_id = ?`
    )
    .get(today, businessId) as {
    total_cnt: number;
    today_cnt: number | null;
    active_users: number;
    security_cnt: number | null;
  };

  return {
    totalActivities: row.total_cnt ?? 0,
    todayActivities: row.today_cnt ?? 0,
    activeUsers: row.active_users ?? 0,
    securityEvents: row.security_cnt ?? 0,
  };
}

export function getAuditLogs(
  businessId: string,
  filters: {
    module?: string;
    q?: string;
    status?: string;
    userId?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
  } = {}
) {
  const db = getDb();
  const where: string[] = ["business_id = ?"];
  const params: Array<string | number> = [businessId];

  if (filters.module && filters.module !== "all") {
    where.push("module = ?");
    params.push(filters.module);
  }
  if (filters.status && filters.status !== "all") {
    where.push("status = ?");
    params.push(filters.status);
  }
  if (filters.userId && filters.userId !== "all") {
    where.push("user_id = ?");
    params.push(filters.userId);
  }
  if (filters.startDate && filters.endDate) {
    where.push("date(created_at) BETWEEN date(?) AND date(?)");
    params.push(filters.startDate, filters.endDate);
  }
  if (filters.q && filters.q.trim()) {
    const like = `%${filters.q.trim()}%`;
    where.push(
      `(COALESCE(user_name, '') LIKE ? OR id LIKE ? OR COALESCE(transaction_ref, '') LIKE ? OR COALESCE(entity_id, '') LIKE ? OR description LIKE ?)`
    );
    params.push(like, like, like, like, like);
  }

  const whereSql = where.join(" AND ");
  const countRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM audit_logs WHERE ${whereSql}`)
    .get(...params) as { cnt: number };

  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 15));
  const total = countRow.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, filters.page ?? 1));
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT id, user_id, user_name, user_role, module, action_type,
              entity_type, entity_id, transaction_ref, description,
              before_state, after_state, metadata, status, created_at
       FROM audit_logs
       WHERE ${whereSql}
       ORDER BY created_at DESC, rowid DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset) as Array<Record<string, unknown>>;

  return {
    items: rows.map((r) => ({ ...r })),
    total,
    page,
    pageSize,
  };
}

export function getStaffActivitySummary(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
         user_id,
         COALESCE(MAX(user_name), 'System') as user_name,
         COALESCE(MAX(user_role), 'staff') as user_role,
         MAX(created_at) as last_active,
         SUM(CASE WHEN module = 'sales' THEN 1 ELSE 0 END) as sales_actions,
         SUM(CASE WHEN module = 'purchase' THEN 1 ELSE 0 END) as purchase_actions,
         SUM(CASE WHEN module = 'inventory' THEN 1 ELSE 0 END) as inventory_actions,
         SUM(CASE WHEN module = 'payments' THEN 1 ELSE 0 END) as payment_actions,
         COUNT(*) as total_actions
       FROM audit_logs
       WHERE business_id = ? AND user_id IS NOT NULL
       GROUP BY user_id
       ORDER BY total_actions DESC`
    )
    .all(businessId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({ ...r }));
}
