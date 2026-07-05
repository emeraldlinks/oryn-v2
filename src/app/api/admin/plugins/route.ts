import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");

  let query = db.Plugin.query().where("workspaceId", "=", workspaceId);
  if (status) query = query.where("status", "=", status);
  const plugins = await query.get();

  return NextResponse.json(plugins);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const body = await req.json();
  const { name, displayName, version, description, author, repositoryUrl, iconUrl, permissions, config, status } = body;

  if (!name || !displayName || !version) {
    return NextResponse.json({ error: "name, displayName, and version are required" }, { status: 400 });
  }

  const existing = await db.Plugin.query()
    .where("workspaceId", "=", workspaceId)
    .where("name", "=", name)
    .first();
  if (existing) {
    return NextResponse.json({ error: "Plugin already installed" }, { status: 409 });
  }

  const plugin = await db.Plugin.insert({
    workspaceId,
    name,
    displayName,
    version,
    description,
    author,
    repositoryUrl,
    iconUrl,
    permissions: permissions || [],
    config: config || {},
    status: status || "inactive",
  });

  return NextResponse.json(plugin, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const body = await req.json();
  const { id, config, status } = body;

  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const updateData: Record<string, unknown> = {};
  if (config !== undefined) updateData.config = config;
  if (status !== undefined) updateData.status = status;

  await db.Plugin.update({ id, workspaceId }, updateData);
  const updated = await db.Plugin.query().where("id", "=", id).first();

  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  await db.Plugin.delete({ id: Number(id), workspaceId });
  return NextResponse.json({ success: true });
}
