import { withFirestoreFlush } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import {
  getProductsMissingHsn,
  listHsnSac,
  upsertHsnSac,
} from "@/lib/gst-service";

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "gst:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const q = request.nextUrl.searchParams.get("q") || undefined;
  return NextResponse.json({
    items: listHsnSac(ctx.activeBusiness.id, q),
    missingProducts: getProductsMissingHsn(ctx.activeBusiness.id),
  });
}

export async function POST(request: NextRequest) {
  return withFirestoreFlush(async () => {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "gst:manage_settings")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const res = upsertHsnSac(
      ctx.activeBusiness.id,
      ctx.user.id,
      ctx.user.name,
      ctx.activeBusiness.role,
      body
    );
    return NextResponse.json({
      ...res,
      items: listHsnSac(ctx.activeBusiness.id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save HSN/SAC" },
      { status: 400 }
    );
  }
  });
}
