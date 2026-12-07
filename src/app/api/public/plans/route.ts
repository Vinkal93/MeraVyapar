import { NextResponse } from "next/server";
import { hydrateDbFromFirestore } from "@/lib/db";
import { listPublicPlansAndAnnouncements } from "@/lib/su-control-service";

export async function GET() {
  await hydrateDbFromFirestore();
  const data = listPublicPlansAndAnnouncements();
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
