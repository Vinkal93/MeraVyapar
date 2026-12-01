import { NextResponse } from "next/server";
import {
  createSession,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { recordAuditEvent } from "@/lib/audit-service";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const db = getDb();
    const user = db
      .prepare("SELECT id, name, email, password_hash FROM users WHERE email = ?")
      .get(email) as
      | { id: string; name: string; email: string; password_hash: string }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const membership = db
      .prepare(
        "SELECT business_id FROM business_members WHERE user_id = ? LIMIT 1"
      )
      .get(user.id) as { business_id: string } | undefined;

    if (!membership) {
      return NextResponse.json(
        { error: "No active business found for this account." },
        { status: 403 }
      );
    }

    const sessionId = createSession(user.id, membership.business_id);
    await setSessionCookie(sessionId);

    recordAuditEvent(db, {
      businessId: membership.business_id,
      userId: user.id,
      userName: user.name,
      module: "security",
      actionType: "Login Successful",
      entityType: "user",
      entityId: user.id,
      description: `${user.name} signed in`,
      status: "success",
    });

    return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
  } catch {
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
