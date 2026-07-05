import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getWorkspacePlan } from "@/lib/plan-features";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const sub = await getWorkspacePlan(wsId);
  if (!sub) return NextResponse.json(null);

  const plan = await db.SubscriptionPlan.get({ id: sub.planId });
  const features = await db.PlanFeature.query()
    .where("planId", "=", sub.planId)
    .where("isEnabled", "=", true)
    .get();

  return NextResponse.json({ subscription: sub, plan, features: features || [] });
}
