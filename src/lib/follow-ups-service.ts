import crypto from "node:crypto";
import { getDb } from "./db";
import { recordAuditEvent } from "./audit-service";
import { roundMoney } from "./sales-calc";

export type FollowUpFilter =
  | "all"
  | "due_today"
  | "yesterday"
  | "overdue"
  | "upcoming"
  | "partial"
  | "unpaid"
  | "follow_up_pending"
  | "payment_promised"
  | "completed";

export type FollowUpType = "whatsapp" | "call" | "in_person" | "other";
export type FollowUpStatus =
  | "pending"
  | "contacted"
  | "payment_promised"
  | "no_response"
  | "completed";

export interface FollowUpInvoiceItem {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string | null;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: string;
  overdueDays: number;
  bucket: "due_today" | "yesterday" | "overdue" | "upcoming" | "no_due_date";
}

export interface CustomerFollowUpSummary {
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  totalOutstanding: number;
  pendingInvoicesCount: number;
  oldestDueDate: string | null;
  overdueDays: number;
  lastFollowUpDate: string | null;
  lastFollowUpStatus: string | null;
  nextFollowUpDate: string | null;
  hasPendingReminder: boolean;
  invoices: FollowUpInvoiceItem[];
}

export interface FollowUpSummaryCardData {
  amount: number;
  customerCount: number;
  invoiceCount: number;
}

export interface PaymentFollowUpsResult {
  referenceDate: string;
  yesterdayDate: string;
  cards: {
    totalOutstanding: FollowUpSummaryCardData;
    dueToday: FollowUpSummaryCardData;
    yesterdayPending: FollowUpSummaryCardData;
    overdue: FollowUpSummaryCardData;
    upcoming: FollowUpSummaryCardData;
    scheduledToday: { customerCount: number; reminderCount: number };
  };
  customDateSummary: FollowUpSummaryCardData | null;
  customers: CustomerFollowUpSummary[];
  reminders: {
    today: Array<Record<string, unknown>>;
    overdue: Array<Record<string, unknown>>;
    upcoming: Array<Record<string, unknown>>;
  };
}

function isoOffset(baseIso: string, deltaDays: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function diffDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.floor((b - a) / 86400000);
}

export function getPaymentFollowUpsDashboard(
  businessId: string,
  opts?: {
    filter?: FollowUpFilter;
    search?: string;
    customDate?: string;
    startDate?: string;
    endDate?: string;
    sortBy?: "due_date" | "outstanding" | "last_follow_up";
    referenceDate?: string;
  }
): PaymentFollowUpsResult {
  const db = getDb();
  const todayIso = opts?.referenceDate || new Date().toISOString().slice(0, 10);
  const yesterdayIso = isoOffset(todayIso, -1);

  // Authoritative unpaid/partial confirmed invoices joined with customers
  const openInvoices = db
    .prepare(
      `SELECT inv.id, inv.invoice_no, inv.invoice_date, inv.due_date,
              inv.total_amount, inv.paid_amount,
              COALESCE(inv.balance_due, inv.total_amount - COALESCE(inv.paid_amount, 0)) as remaining,
              COALESCE(inv.payment_status, 'unpaid') as payment_status,
              inv.customer_id,
              COALESCE(c.name, inv.customer_name) as customer_name,
              COALESCE(c.phone, inv.customer_phone) as customer_phone
       FROM sales_invoices inv
       LEFT JOIN customers c ON c.id = inv.customer_id
       WHERE inv.business_id = ?
         AND inv.status != 'cancelled'
         AND COALESCE(inv.balance_due, inv.total_amount - COALESCE(inv.paid_amount, 0)) > 0.009
         AND inv.customer_id IS NOT NULL`
    )
    .all(businessId) as Array<Record<string, unknown>>;

  const allFollowUps = (
    db
      .prepare(
        `SELECT pfu.*, c.name as customer_name, c.phone as customer_phone, inv.invoice_no
         FROM payment_follow_ups pfu
         JOIN customers c ON c.id = pfu.customer_id
         LEFT JOIN sales_invoices inv ON inv.id = pfu.invoice_id
         WHERE pfu.business_id = ?
         ORDER BY pfu.created_at DESC`
      )
      .all(businessId) as Array<Record<string, unknown>>
  ).map((r) => ({ ...r }));

  const latestByCustomer = new Map<string, Record<string, unknown>>();
  for (const f of allFollowUps) {
    const cid = String(f.customer_id);
    if (!latestByCustomer.has(cid)) latestByCustomer.set(cid, f);
  }

  // Compute 5 invoice-based KPI cards (never double-counting unique customers!)
  const cardAcc = {
    total: { amt: 0, custs: new Set<string>(), invs: 0 },
    today: { amt: 0, custs: new Set<string>(), invs: 0 },
    yesterday: { amt: 0, custs: new Set<string>(), invs: 0 },
    overdue: { amt: 0, custs: new Set<string>(), invs: 0 },
    upcoming: { amt: 0, custs: new Set<string>(), invs: 0 },
    custom: { amt: 0, custs: new Set<string>(), invs: 0 },
  };

  const customerMap = new Map<string, CustomerFollowUpSummary>();

  for (const r of openInvoices) {
    const cid = String(r.customer_id);
    const rem = roundMoney(Number(r.remaining || 0));
    const due = r.due_date ? String(r.due_date) : null;
    const overdueDays = due && due < todayIso ? diffDays(due, todayIso) : 0;

    let bucket: FollowUpInvoiceItem["bucket"] = "no_due_date";
    if (due) {
      if (due === todayIso) bucket = "due_today";
      else if (due === yesterdayIso) bucket = "yesterday";
      else if (due < todayIso) bucket = "overdue";
      else bucket = "upcoming";
    }

    cardAcc.total.amt += rem;
    cardAcc.total.custs.add(cid);
    cardAcc.total.invs += 1;

    if (bucket === "due_today") {
      cardAcc.today.amt += rem;
      cardAcc.today.custs.add(cid);
      cardAcc.today.invs += 1;
    } else if (bucket === "yesterday") {
      cardAcc.yesterday.amt += rem;
      cardAcc.yesterday.custs.add(cid);
      cardAcc.yesterday.invs += 1;
      // Yesterday's unpaid invoice is also past due (< today)
      cardAcc.overdue.amt += rem;
      cardAcc.overdue.custs.add(cid);
      cardAcc.overdue.invs += 1;
    } else if (bucket === "overdue") {
      cardAcc.overdue.amt += rem;
      cardAcc.overdue.custs.add(cid);
      cardAcc.overdue.invs += 1;
    } else if (bucket === "upcoming") {
      cardAcc.upcoming.amt += rem;
      cardAcc.upcoming.custs.add(cid);
      cardAcc.upcoming.invs += 1;
    }

    if (opts?.customDate && due === opts.customDate) {
      cardAcc.custom.amt += rem;
      cardAcc.custom.custs.add(cid);
      cardAcc.custom.invs += 1;
    }

    const invItem: FollowUpInvoiceItem = {
      id: String(r.id),
      invoiceNo: String(r.invoice_no),
      invoiceDate: String(r.invoice_date),
      dueDate: due,
      totalAmount: roundMoney(Number(r.total_amount || 0)),
      paidAmount: roundMoney(Number(r.paid_amount || 0)),
      outstandingAmount: rem,
      paymentStatus: String(r.payment_status || "unpaid"),
      overdueDays,
      bucket,
    };

    const existing = customerMap.get(cid);
    if (!existing) {
      const latestFu = latestByCustomer.get(cid);
      customerMap.set(cid, {
        customerId: cid,
        customerName: String(r.customer_name || "Customer"),
        customerPhone: (r.customer_phone as string | null) ?? null,
        totalOutstanding: rem,
        pendingInvoicesCount: 1,
        oldestDueDate: due,
        overdueDays,
        lastFollowUpDate: latestFu ? String(latestFu.follow_up_date) : null,
        lastFollowUpStatus: latestFu ? String(latestFu.status) : null,
        nextFollowUpDate: latestFu?.next_follow_up_date ? String(latestFu.next_follow_up_date) : null,
        hasPendingReminder: Boolean(
          latestFu &&
            Number(latestFu.reminder_completed || 0) === 0 &&
            latestFu.next_follow_up_date
        ),
        invoices: [invItem],
      });
    } else {
      existing.totalOutstanding = roundMoney(existing.totalOutstanding + rem);
      existing.pendingInvoicesCount += 1;
      if (due && (!existing.oldestDueDate || due < existing.oldestDueDate)) {
        existing.oldestDueDate = due;
      }
      if (overdueDays > existing.overdueDays) existing.overdueDays = overdueDays;
      existing.invoices.push(invItem);
    }
  }

  // Reminders buckets
  const openReminders = allFollowUps.filter(
    (f) => Number(f.reminder_completed || 0) === 0 && f.next_follow_up_date
  );
  const todayReminders = openReminders.filter((f) => String(f.next_follow_up_date) === todayIso);
  const overdueReminders = openReminders.filter((f) => String(f.next_follow_up_date) < todayIso);
  const upcomingReminders = openReminders.filter((f) => String(f.next_follow_up_date) > todayIso);
  const scheduledTodayCustomers = new Set(todayReminders.map((r) => String(r.customer_id)));

  // Filter customers list
  let filteredCustomers = Array.from(customerMap.values());
  const filter = opts?.filter || "all";

  if (filter === "due_today") {
    filteredCustomers = filteredCustomers.filter((c) =>
      c.invoices.some((i) => i.bucket === "due_today")
    );
  } else if (filter === "yesterday") {
    filteredCustomers = filteredCustomers.filter((c) =>
      c.invoices.some((i) => i.bucket === "yesterday")
    );
  } else if (filter === "overdue") {
    filteredCustomers = filteredCustomers.filter((c) =>
      c.invoices.some((i) => i.bucket === "overdue" || i.bucket === "yesterday")
    );
  } else if (filter === "upcoming") {
    filteredCustomers = filteredCustomers.filter((c) =>
      c.invoices.some((i) => i.bucket === "upcoming")
    );
  } else if (filter === "partial") {
    filteredCustomers = filteredCustomers.filter((c) =>
      c.invoices.some((i) => i.paymentStatus === "partial" || i.paidAmount > 0)
    );
  } else if (filter === "unpaid") {
    filteredCustomers = filteredCustomers.filter((c) =>
      c.invoices.some((i) => i.paidAmount <= 0)
    );
  } else if (filter === "follow_up_pending") {
    filteredCustomers = filteredCustomers.filter(
      (c) => !c.lastFollowUpStatus || c.lastFollowUpStatus === "pending" || c.hasPendingReminder
    );
  } else if (filter === "payment_promised") {
    filteredCustomers = filteredCustomers.filter(
      (c) => c.lastFollowUpStatus === "payment_promised"
    );
  } else if (filter === "completed") {
    filteredCustomers = filteredCustomers.filter((c) => c.lastFollowUpStatus === "completed");
  }

  if (opts?.customDate) {
    filteredCustomers = filteredCustomers.filter((c) =>
      c.invoices.some((i) => i.dueDate === opts.customDate)
    );
  } else if (opts?.startDate && opts?.endDate) {
    filteredCustomers = filteredCustomers.filter((c) =>
      c.invoices.some(
        (i) => i.dueDate && i.dueDate >= opts.startDate! && i.dueDate <= opts.endDate!
      )
    );
  }

  if (opts?.search?.trim()) {
    const q = opts.search.trim().toLowerCase();
    filteredCustomers = filteredCustomers.filter(
      (c) =>
        c.customerName.toLowerCase().includes(q) ||
        (c.customerPhone || "").toLowerCase().includes(q) ||
        c.invoices.some((i) => i.invoiceNo.toLowerCase().includes(q))
    );
  }

  const sortBy = opts?.sortBy || "due_date";
  filteredCustomers.sort((a, b) => {
    if (sortBy === "outstanding") return b.totalOutstanding - a.totalOutstanding;
    if (sortBy === "last_follow_up") {
      return (b.lastFollowUpDate || "").localeCompare(a.lastFollowUpDate || "");
    }
    return (a.oldestDueDate || "9999-12-31").localeCompare(b.oldestDueDate || "9999-12-31");
  });

  return {
    referenceDate: todayIso,
    yesterdayDate: yesterdayIso,
    cards: {
      totalOutstanding: {
        amount: roundMoney(cardAcc.total.amt),
        customerCount: cardAcc.total.custs.size,
        invoiceCount: cardAcc.total.invs,
      },
      dueToday: {
        amount: roundMoney(cardAcc.today.amt),
        customerCount: cardAcc.today.custs.size,
        invoiceCount: cardAcc.today.invs,
      },
      yesterdayPending: {
        amount: roundMoney(cardAcc.yesterday.amt),
        customerCount: cardAcc.yesterday.custs.size,
        invoiceCount: cardAcc.yesterday.invs,
      },
      overdue: {
        amount: roundMoney(cardAcc.overdue.amt),
        customerCount: cardAcc.overdue.custs.size,
        invoiceCount: cardAcc.overdue.invs,
      },
      upcoming: {
        amount: roundMoney(cardAcc.upcoming.amt),
        customerCount: cardAcc.upcoming.custs.size,
        invoiceCount: cardAcc.upcoming.invs,
      },
      scheduledToday: {
        customerCount: scheduledTodayCustomers.size,
        reminderCount: todayReminders.length,
      },
    },
    customDateSummary: opts?.customDate
      ? {
          amount: roundMoney(cardAcc.custom.amt),
          customerCount: cardAcc.custom.custs.size,
          invoiceCount: cardAcc.custom.invs,
        }
      : null,
    customers: filteredCustomers,
    reminders: {
      today: todayReminders,
      overdue: overdueReminders,
      upcoming: upcomingReminders,
    },
  };
}

export function getCustomerFollowUpDetail(businessId: string, customerId: string) {
  const db = getDb();
  const customer = db
    .prepare("SELECT * FROM customers WHERE id = ? AND business_id = ?")
    .get(customerId, businessId) as Record<string, unknown> | undefined;
  if (!customer) return null;

  const invoices = db
    .prepare(
      `SELECT id, invoice_no, invoice_date, due_date, total_amount, paid_amount,
              COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) as outstanding_amount,
              COALESCE(payment_status, 'unpaid') as payment_status
       FROM sales_invoices
       WHERE business_id = ? AND customer_id = ? AND status != 'cancelled'
         AND COALESCE(balance_due, total_amount - COALESCE(paid_amount, 0)) > 0.009
       ORDER BY COALESCE(due_date, invoice_date) ASC`
    )
    .all(businessId, customerId) as Array<Record<string, unknown>>;

  const payments = db
    .prepare(
      `SELECT id, payment_date, payment_method, reference_no, amount, notes
       FROM customer_payments
       WHERE business_id = ? AND customer_id = ?
       ORDER BY payment_date DESC, created_at DESC LIMIT 25`
    )
    .all(businessId, customerId) as Array<Record<string, unknown>>;

  const followUps = db
    .prepare(
      `SELECT pfu.*, inv.invoice_no
       FROM payment_follow_ups pfu
       LEFT JOIN sales_invoices inv ON inv.id = pfu.invoice_id
       WHERE pfu.business_id = ? AND pfu.customer_id = ?
       ORDER BY pfu.created_at DESC`
    )
    .all(businessId, customerId) as Array<Record<string, unknown>>;

  const totalBilledRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount), 0) as total_billed, COALESCE(SUM(paid_amount), 0) as total_paid
       FROM sales_invoices WHERE business_id = ? AND customer_id = ? AND status != 'cancelled'`
    )
    .get(businessId, customerId) as { total_billed: number; total_paid: number };

  return {
    customer: { ...customer },
    invoices: invoices.map((i) => ({ ...i })),
    payments: payments.map((p) => ({ ...p })),
    followUps: followUps.map((f) => ({ ...f })),
    ledgerSummary: {
      totalBilled: roundMoney(totalBilledRow.total_billed),
      totalPaid: roundMoney(totalBilledRow.total_paid),
      currentBalance: roundMoney(Number(customer.balance || 0)),
    },
  };
}

export function addPaymentFollowUp(
  businessId: string,
  userId: string,
  userName: string,
  input: {
    customerId: string;
    invoiceId?: string | null;
    followUpType: FollowUpType;
    message: string;
    followUpDate?: string;
    nextFollowUpDate?: string | null;
    status: FollowUpStatus;
    whatsappStatus?: "prepared" | "opened_by_user" | "sent_confirmed" | "delivered" | null;
    idempotencyKey?: string;
  }
) {
  if (!input.customerId) throw new Error("Customer is required.");
  if (!input.message?.trim()) throw new Error("Follow-up message or notes are required.");

  const db = getDb();
  const cust = db
    .prepare("SELECT id, name FROM customers WHERE id = ? AND business_id = ?")
    .get(input.customerId, businessId) as { id: string; name: string } | undefined;
  if (!cust) throw new Error("Customer not found.");

  if (input.idempotencyKey) {
    const existing = db
      .prepare("SELECT * FROM payment_follow_ups WHERE business_id = ? AND idempotency_key = ?")
      .get(businessId, input.idempotencyKey);
    if (existing) return existing;
  }

  const id = `pfu_${crypto.randomUUID()}`;
  const followUpDate = input.followUpDate || new Date().toISOString().slice(0, 10);
  const completed = input.status === "completed" ? 1 : 0;

  db.prepare(
    `INSERT INTO payment_follow_ups (
       id, business_id, customer_id, invoice_id, follow_up_type, message,
       follow_up_date, next_follow_up_date, status, whatsapp_status,
       reminder_completed, completed_at, idempotency_key, created_by, created_by_name
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    businessId,
    input.customerId,
    input.invoiceId || null,
    input.followUpType,
    input.message.trim(),
    followUpDate,
    input.nextFollowUpDate || null,
    input.status,
    input.whatsappStatus || null,
    completed,
    completed ? new Date().toISOString() : null,
    input.idempotencyKey || null,
    userId,
    userName
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    module: "customers",
    actionType: "payment_follow_up_logged",
    entityType: "customer",
    entityId: input.customerId,
    description: `Logged ${input.followUpType} follow-up for ${cust.name} (${input.status})`,
  });

  return db.prepare("SELECT * FROM payment_follow_ups WHERE id = ?").get(id);
}

export function updateFollowUpReminder(
  businessId: string,
  userId: string,
  userName: string,
  followUpId: string,
  action: "complete" | "reschedule",
  nextFollowUpDate?: string
) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM payment_follow_ups WHERE id = ? AND business_id = ?")
    .get(followUpId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Follow-up reminder not found.");

  if (action === "complete") {
    db.prepare(
      `UPDATE payment_follow_ups
       SET reminder_completed = 1, status = 'completed', completed_at = datetime('now')
       WHERE id = ? AND business_id = ?`
    ).run(followUpId, businessId);
  } else {
    if (!nextFollowUpDate) throw new Error("New follow-up date is required.");
    db.prepare(
      `UPDATE payment_follow_ups
       SET next_follow_up_date = ?, reminder_completed = 0
       WHERE id = ? AND business_id = ?`
    ).run(nextFollowUpDate, followUpId, businessId);
  }

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    module: "customers",
    actionType: action === "complete" ? "reminder_completed" : "reminder_rescheduled",
    entityType: "customer",
    entityId: String(existing.customer_id),
    description:
      action === "complete"
        ? "Marked payment reminder completed"
        : `Rescheduled payment reminder to ${nextFollowUpDate}`,
  });

  return db.prepare("SELECT * FROM payment_follow_ups WHERE id = ?").get(followUpId);
}

export function buildHindiEnglishReminderMessage(params: {
  businessName: string;
  customerName: string;
  invoiceNo?: string | null;
  outstandingAmount: number;
  dueDate?: string | null;
  overdueDays?: number;
}): string {
  const amt = `₹${Number(params.outstandingAmount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const invLine = params.invoiceNo ? `Invoice No: *${params.invoiceNo}*\n` : "";
  const dueLine = params.dueDate
    ? `Due Date: ${params.dueDate}${params.overdueDays && params.overdueDays > 0 ? ` (${params.overdueDays} days overdue)` : ""}\n`
    : "";

  return (
    `Namaste ${params.customerName} ji,\n\n` +
    `This is a gentle payment reminder from *${params.businessName}*.\n` +
    `${invLine}` +
    `Pending Amount: *${amt}*\n` +
    `${dueLine}\n` +
    `Kripya apna pending payment jald se jald clear karne ki kripa karein. Dhanyavaad!`
  );
}
