import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || session.user.role !== "superadmin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();

  const allowed: Record<string, unknown> = {};
  const fields = ["name", "description", "price", "currency", "billingCycle", "active", "sortOrder", "isPopular", "trialDays"];
  for (const f of fields) {
    if (body[f] !== undefined) allowed[f] = body[f];
  }

  await db.SubscriptionPlan.update({ id: Number(id) }, allowed);
  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || session.user.role !== "superadmin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  // Delete features first
  await db.PlanFeature.query().where("planId", "=", Number(id)).delete();
  // Delete subscriptions on this plan
  await db.Subscription.query().where("planId", "=", Number(id)).delete();
  // Delete plan
  await db.SubscriptionPlan.delete({ id: Number(id) });

  return NextResponse.json({ success: true });
}
