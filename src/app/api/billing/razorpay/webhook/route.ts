import { NextRequest, NextResponse } from "next/server";
import { hydrateDbFromFirestore, syncDbToFirestore } from "@/lib/db";
import {
  handleRazorpayWebhook,
  RazorpayConfigError,
} from "@/lib/billing-service";

export async function POST(req: NextRequest) {
  try {
    await hydrateDbFromFirestore();
    const signature = req.headers.get("x-razorpay-signature") || "";
    const rawBody = await req.text();
    const res = handleRazorpayWebhook(rawBody, signature);
    await syncDbToFirestore();
    return NextResponse.json(res);
  } catch (err) {
    if (err instanceof RazorpayConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook verification failed." },
      { status: 400 }
    );
  }
}
