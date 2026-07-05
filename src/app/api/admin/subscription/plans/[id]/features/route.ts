import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const features = await db.PlanFeature.query()
    .where("planId", "=", Number(id))
    .orderBy("createdAt", "ASC")
    .get();

  return NextResponse.json(features || []);
}
