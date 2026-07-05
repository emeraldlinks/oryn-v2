import { NextResponse } from "next/server";
import crypto from "crypto";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  const body = await req.text();
  const signature = req.headers.get("x-paystack-signature") || "";

  const secret = process.env.PAYSTACK_SECRET_KEY || "";
  const expectedSig = crypto.createHmac("sha512", secret).update(body).digest("hex");

  if (signature !== expectedSig) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const event = JSON.parse(body);

    if (event.event === "charge.success") {
      const data = event.data;
      const metadata = data.metadata || {};
      const planId = Number(metadata.planId);
      const workspaceId = Number(metadata.workspaceId);
      const reference = data.reference;
      const amount = data.amount / 100;
      const currency = data.currency;

      if (!planId || !workspaceId) {
        return NextResponse.json({ error: "Missing metadata" }, { status: 400 });
      }

      // Cancel existing active subscription
      const existing = await db.Subscription.query()
        .where("workspaceId", "=", workspaceId)
        .where("status", "in", ["active", "trialing"])
        .first();
      if (existing) {
        await db.Subscription.update(
          { id: existing.id },
          { status: "cancelled", cancelledAt: new Date().toISOString() }
        );
      }

      // Create new subscription
      const startDate = new Date().toISOString();
      const nextBillingDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      await db.Subscription.insert({
        workspaceId,
        planId,
        status: "active",
        startDate,
        nextBillingDate,
        amount,
        currency,
        paymentProvider: "paystack",
        paymentProviderId: reference,
      });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
