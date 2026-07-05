import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { planId } = await req.json();
    if (!planId) return NextResponse.json({ error: "Plan ID required" }, { status: 400 });

    const plan = await db.SubscriptionPlan.get({ id: Number(planId), active: true, isGlobal: true });
    if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });

    const wsId = Number(session.user.workspaceId);
    const userEmail = session.user.email;

    if (plan.price === 0) {
      // Free plan — activate immediately
      const existing = await db.Subscription.query()
        .where("workspaceId", "=", wsId)
        .where("status", "in", ["active", "trialing"])
        .first();

      if (existing) {
        await db.Subscription.update({ id: existing.id }, { status: "cancelled", cancelledAt: new Date().toISOString() });
      }

      await db.Subscription.insert({
        workspaceId: wsId,
        planId: plan.id!,
        status: "active",
        startDate: new Date().toISOString(),
        amount: 0,
        currency: plan.currency,
      });

      return NextResponse.json({ success: true, plan, free: true });
    }

    // Paid plan — create Paystack checkout
    const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
    if (!paystackSecret) return NextResponse.json({ error: "Payment not configured" }, { status: 500 });

    const callbackUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/app/subscription?success=true`;

    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: userEmail,
        amount: Math.round(plan.price * 100),
        currency: plan.currency,
        callback_url: callbackUrl,
        metadata: {
          planId: plan.id,
          workspaceId: wsId,
          planName: plan.name,
        },
      }),
    });

    const paystackData = await paystackRes.json();
    if (!paystackData.status) {
      return NextResponse.json({ error: "Payment initialization failed" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      authorizationUrl: paystackData.data.authorization_url,
      reference: paystackData.data.reference,
    });
  } catch {
    return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
  }
}
