import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const { searchParams } = new URL(req.url);
  const triggerType = searchParams.get("triggerType");
  const active = searchParams.get("active");
  const template = searchParams.get("template");

  let query = db.Workflow.query()
    .where("workspaceId", "=", wsId)
    .orderBy("createdAt", "DESC");

  if (triggerType) query = query.where("triggerType", "=", triggerType);
  if (active !== null) query = query.where("active", "=", active === "true");
  if (template !== null) query = query.where("isTemplate", "=", template === "true");

  const workflows = await query.get();

  return NextResponse.json(workflows);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  const workflow = await db.Workflow.insert({
    workspaceId: Number(session.user.workspaceId),
    name: body.name,
    description: body.description,
    pluginId: body.pluginId,
    triggerType: body.triggerType || "webhook",
    triggerConfig: body.triggerConfig || {},
    steps: body.steps || [],
    errorConfig: body.errorConfig || {},
    active: body.active ?? true,
    runCount: 0,
    isTemplate: body.isTemplate || false,
    status: "draft",
  });

  return NextResponse.json(workflow, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { id, ...data } = body;

  await db.Workflow.update(
    { id: Number(id), workspaceId: Number(session.user.workspaceId) },
    data
  );

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  await db.Workflow.delete({ id: Number(id), workspaceId: Number(session.user.workspaceId) });

  return NextResponse.json({ success: true });
}
