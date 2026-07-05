import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);
  const { id } = await params;

  const run = await db.AutomationRun.query()
    .where("id", "=", Number(id))
    .where("workspaceId", "=", workspaceId)
    .first();

  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });

  const steps = await db.AutomationStep.query()
    .where("runId", "=", Number(id))
    .orderBy("stepOrder", "ASC")
    .get();

  return NextResponse.json({ ...run, steps });
}
