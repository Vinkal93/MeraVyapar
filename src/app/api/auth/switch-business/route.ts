import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as { businessId?: string };
  const targetId = body.businessId?.trim();
  if (!targetId) {
    return NextResponse.json({ error: "businessId is required" }, { status: 400 });
  }

  const allowed = ctx.businesses.some((b) => b.id === targetId);
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  db.prepare("UPDATE sessions SET active_business_id = ? WHERE id = ?").run(
    targetId,
    ctx.sessionId
  );

  return NextResponse.json({ ok: true });
}
