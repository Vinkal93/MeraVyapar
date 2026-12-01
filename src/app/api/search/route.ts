import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { globalSearch } from "@/lib/dashboard-service";

export async function GET(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") ?? "";
  const groups = globalSearch(ctx.activeBusiness.id, q);

  return NextResponse.json({ groups });
}
