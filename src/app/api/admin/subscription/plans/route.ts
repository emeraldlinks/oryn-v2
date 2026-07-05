import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { ALL_FEATURES } from "@/lib/plan-features";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user || (session.user.role !== "superadmin" && session.user.role !== "admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const plans = await db.SubscriptionPlan.query()
    .where("isGlobal", "=", true)
    .orderBy("sortOrder", "ASC")
    .get();

  const result = await Promise.all(
    (plans || []).map(async (plan: any) => {
      const features = await db.PlanFeature.query()
        .where("planId", "=", plan.id)
        .get();
      return { ...plan, planFeatures: features || [] };
    })
  );

  return NextResponse.json(result);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user || session.user.role !== "superadmin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    if (!body.name) return NextResponse.json({ error: "Name required" }, { status: 400 });

    const plan = await db.SubscriptionPlan.insert({
      name: body.name,
      description: body.description || "",
      price: Number(body.price) || 0,
      currency: body.currency || "USD",
      billingCycle: body.billingCycle || "monthly",
      active: body.active !== false,
      sortOrder: Number(body.sortOrder) || 0,
      isPopular: body.isPopular === true,
      trialDays: Number(body.trialDays) || 0,
      isGlobal: true,
    });

    // Auto-create features for new plan
    for (const feat of ALL_FEATURES) {
      await db.PlanFeature.insert({
        planId: plan.id!,
        featureKey: feat.key,
        featureName: feat.name,
        description: feat.description,
        isEnabled: false,
      });
    }

    return NextResponse.json(plan, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create plan" }, { status: 500 });
  }
}
