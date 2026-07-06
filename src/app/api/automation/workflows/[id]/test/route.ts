import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { workflowEngine } from "@/lib/plugin-system/workflow";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);
  const { id } = await params;

  const body = await req.json();
  const payload = body.payload || { test: true, triggeredAt: new Date().toISOString() };

  try {
    const result = await workflowEngine.execute(Number(id), workspaceId, payload, true);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Workflow test failed" }, { status: 400 });
  }
}
