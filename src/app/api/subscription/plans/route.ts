import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const plans = await db.SubscriptionPlan.query()
      .where("active", "=", true)
      .where("isGlobal", "=", true)
      .orderBy("sortOrder", "ASC")
      .get();

    // Attach features
    const result = await Promise.all(
      (plans || []).map(async (plan: any) => {
        const features = await db.PlanFeature.query()
          .where("planId", "=", plan.id)
          .orderBy("createdAt", "ASC")
          .get();
        return { ...plan, planFeatures: features || [] };
      })
    );

    return NextResponse.json(result);
  } catch {
    return NextResponse.json([]);
  }
}
