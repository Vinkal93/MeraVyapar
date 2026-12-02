import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import {
  createBusinessBackupExport,
  listBackups,
} from "@/lib/settings-service";

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "settings:manage_backup")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const download = request.nextUrl.searchParams.get("download");
  if (download === "json") {
    const payload = createBusinessBackupExport(
      ctx.activeBusiness.id,
      ctx.user.id,
      ctx.user.name,
      ctx.activeBusiness.role
    );
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="mera-vyapar-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  }

  return NextResponse.json({ items: listBackups(ctx.activeBusiness.id) });
}
