import { withFirestoreFlush } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import {
  createLedger,
  getLedgerStatement,
  listLedgers,
} from "@/lib/accounting-service";

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "accounts:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const ledgerId = sp.get("ledgerId");
  if (ledgerId) {
    try {
      const statement = getLedgerStatement(
        ctx.activeBusiness.id,
        ledgerId,
        sp.get("start") || undefined,
        sp.get("end") || undefined
      );
      return NextResponse.json({ statement });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Ledger not found" },
        { status: 404 }
      );
    }
  }

  return NextResponse.json({ items: listLedgers(ctx.activeBusiness.id) });
}

export async function POST(request: NextRequest) {
  return withFirestoreFlush(async () => {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "accounts:manage_masters")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const res = createLedger(
      ctx.activeBusiness.id,
      ctx.user.id,
      ctx.user.name,
      ctx.activeBusiness.role,
      body
    );
    return NextResponse.json({ ...res, items: listLedgers(ctx.activeBusiness.id) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create ledger" },
      { status: 400 }
    );
  }
  });
}
