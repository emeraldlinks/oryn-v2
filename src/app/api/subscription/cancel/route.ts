import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);

  const sub = await db.Subscription.query()
    .where("workspaceId", "=", wsId)
    .where("status", "in", ["active", "trialing"])
    .first();

  if (!sub) return NextResponse.json({ error: "No active subscription" }, { status: 400 });

  await db.Subscription.update(
    { id: sub.id },
    { status: "cancelled", cancelledAt: new Date().toISOString() }
  );

  return NextResponse.json({ success: true });
}
