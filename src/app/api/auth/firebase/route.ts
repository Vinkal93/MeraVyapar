import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSession, hashPassword, setSessionCookie } from "@/lib/auth";
import { initializeBusinessAccounting } from "@/lib/accounting-engine";
import { getDb } from "@/lib/db";
import { verifyFirebaseIdToken } from "@/lib/firebase-admin";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      idToken?: string;
      name?: string;
      businessName?: string;
      plan?: string;
    };

    const idToken = body.idToken?.trim();
    if (!idToken) {
      return NextResponse.json(
        { error: "Firebase ID token is required." },
        { status: 400 }
      );
    }

    // Cryptographically verify the Firebase ID token using Google's RS256 certificates
    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded.email) {
      return NextResponse.json(
        { error: "Verified Firebase account does not include an email." },
        { status: 400 }
      );
    }

    const email = decoded.email.toLowerCase();
    const displayName =
      body.name?.trim() ||
      (typeof decoded.name === "string" ? decoded.name.trim() : "") ||
      email.split("@")[0] ||
      "Business Owner";

    const db = getDb();
    let user = db
      .prepare("SELECT id, name, email FROM users WHERE email = ?")
      .get(email) as { id: string; name: string; email: string } | undefined;

    let businessId: string | undefined;

    if (!user) {
      const userId = `fb_${decoded.uid}`;
      businessId = `biz_${crypto.randomUUID()}`;
      const memberId = `mem_${crypto.randomUUID()}`;
      const bizName =
        body.businessName?.trim() || `${displayName}'s Business`;
      const plan = body.plan === "pro" ? "pro" : "free";

      db.exec("BEGIN");
      try {
        db.prepare(
          "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
        ).run(
          userId,
          displayName,
          email,
          hashPassword(crypto.randomUUID())
        );

        db.prepare(
          "INSERT INTO businesses (id, name, plan) VALUES (?, ?, ?)"
        ).run(businessId, bizName, plan);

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
          `Welcome to ${bizName}. Add your first product or create a bill to get started.`
        );
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      user = { id: userId, name: displayName, email };
    } else {
      const membership = db
        .prepare(
          "SELECT business_id FROM business_members WHERE user_id = ? LIMIT 1"
        )
        .get(user.id) as { business_id: string } | undefined;
      businessId = membership?.business_id;
    }

    if (!businessId) {
      return NextResponse.json(
        { error: "No business workspace linked to this account." },
        { status: 403 }
      );
    }

    const sessionId = createSession(user.id, businessId);
    await setSessionCookie(sessionId);

    return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("Missing Firebase Admin SDK")) {
      return NextResponse.json(
        {
          error:
            "Server Firebase Admin credentials are not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY in deployment environment variables.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Invalid or expired Firebase authentication token." },
      { status: 401 }
    );
  }
}
