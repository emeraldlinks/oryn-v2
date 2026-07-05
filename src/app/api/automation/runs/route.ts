import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const { searchParams } = new URL(req.url);
  const workflowId = searchParams.get("workflowId");
  const status = searchParams.get("status");
  const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
  const offset = Number(searchParams.get("offset")) || 0;

  let query = db.AutomationRun.query()
    .where("workspaceId", "=", workspaceId)
    .orderBy("createdAt", "DESC")
    .limit(limit)
    .offset(offset);

  if (workflowId) query = query.where("workflowId", "=", Number(workflowId));
  if (status) query = query.where("status", "=", status);

  const runs = await query.get();
  const total = await db.AutomationRun.count({ workspaceId });

  return NextResponse.json({ runs, total, limit, offset });
}
