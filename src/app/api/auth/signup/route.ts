import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSession, hashPassword, setSessionCookie } from "@/lib/auth";
import { initializeBusinessAccounting } from "@/lib/accounting-engine";
import { getDb } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string;
      businessName?: string;
      email?: string;
      password?: string;
      plan?: string;
    };

    const name = body.name?.trim();
    const businessName = body.businessName?.trim();
    const email = body.email?.trim().toLowerCase();
    const password = body.password ?? "";
    const plan = body.plan === "pro" ? "pro" : "free";

    if (!name || !businessName || !email || password.length < 6) {
      return NextResponse.json(
        {
          error:
            "Name, business name, valid email, and password (min 6 characters) are required.",
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = `usr_${crypto.randomUUID()}`;
    const businessId = `biz_${crypto.randomUUID()}`;
    const memberId = `mem_${crypto.randomUUID()}`;

    db.exec("BEGIN");
    try {
      db.prepare(
        "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
      ).run(userId, name, email, hashPassword(password));

      db.prepare(
        "INSERT INTO businesses (id, name, plan) VALUES (?, ?, ?)"
      ).run(businessId, businessName, plan);

      db.prepare(
        "INSERT INTO business_members (id, business_id, user_id, role) VALUES (?, ?, ?, 'owner')"
      ).run(memberId, businessId, userId);

      initializeBusinessAccounting(db, businessId);

      db.prepare(
        "INSERT INTO notifications (id, business_id, title, message, category) VALUES (?, ?, ?, ?, 'info')"
      ).run(
        `not_${crypto.randomUUID()}`,
        businessId,
        "Workspace Ready",
        `Welcome to ${businessName}. Add your first product or create a bill to get started.`
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const sessionId = createSession(userId, businessId);
    await setSessionCookie(sessionId);

    return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
  } catch {
    return NextResponse.json(
      { error: "Failed to create account." },
      { status: 500 }
    );
  }
}
