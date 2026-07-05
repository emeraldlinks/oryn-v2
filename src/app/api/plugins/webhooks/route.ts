import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { webhookManager } from "@/lib/plugin-system/webhook";
import { db } from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const webhooks = await webhookManager.getWebhooksForWorkspace(workspaceId);
  return NextResponse.json(webhooks);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const body = await req.json();
  const { pluginId, triggerType, webhookUrl } = body;
  if (!pluginId || !triggerType || !webhookUrl) {
    return NextResponse.json({ error: "pluginId, triggerType, and webhookUrl are required" }, { status: 400 });
  }

  await webhookManager.registerWebhook(workspaceId, Number(pluginId), triggerType, webhookUrl);
  return NextResponse.json({ success: true }, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  await webhookManager.unregisterWebhook(Number(id), workspaceId);
  return NextResponse.json({ success: true });
}
