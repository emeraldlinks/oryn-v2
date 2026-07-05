import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string; featureId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || session.user.role !== "superadmin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { featureId } = await params;
  const body = await req.json();

  const allowed: Record<string, unknown> = {};
  if (body.isEnabled !== undefined) allowed.isEnabled = body.isEnabled;
  if (body.featureName !== undefined) allowed.featureName = body.featureName;
  if (body.description !== undefined) allowed.description = body.description;

  await db.PlanFeature.update({ id: Number(featureId) }, allowed);
  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string; featureId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || session.user.role !== "superadmin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { featureId } = await params;
  await db.PlanFeature.delete({ id: Number(featureId) });
  return NextResponse.json({ success: true });
}
