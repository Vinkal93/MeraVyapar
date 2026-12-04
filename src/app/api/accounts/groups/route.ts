import { withFirestoreFlush } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import {
  createAccountGroup,
  listAccountGroups,
  updateAccountGroup,
} from "@/lib/accounting-service";

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "accounts:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ items: listAccountGroups(ctx.activeBusiness.id) });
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
    const res = createAccountGroup(
      ctx.activeBusiness.id,
      ctx.user.id,
      ctx.user.name,
      ctx.activeBusiness.role,
      body
    );
    return NextResponse.json({ ...res, items: listAccountGroups(ctx.activeBusiness.id) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create account group" },
      { status: 400 }
    );
  }
  });
}

export async function PATCH(request: NextRequest) {
  return withFirestoreFlush(async () => {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "accounts:manage_masters")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    updateAccountGroup(
      ctx.activeBusiness.id,
      ctx.user.id,
      ctx.user.name,
      ctx.activeBusiness.role,
      body.groupId,
      body
    );
    return NextResponse.json({ items: listAccountGroups(ctx.activeBusiness.id) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update account group" },
      { status: 400 }
    );
  }
  });
}
