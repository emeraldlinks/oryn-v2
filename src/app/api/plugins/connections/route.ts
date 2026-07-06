import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { authManager } from "@/lib/plugin-system/auth-manager";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const { searchParams } = new URL(req.url);
  const pluginId = searchParams.get("pluginId");

  let query = db.PluginConnection.query().where("workspaceId", "=", workspaceId);
  if (pluginId) query = query.where("pluginId", "=", Number(pluginId));
  const connections = await query.get();

  // Strip sensitive credentials
  const sanitized = connections.map((c: any) => ({
    ...c,
    credentials: undefined,
    accessToken: c.accessToken ? "••••••" + c.accessToken.slice(-4) : null,
    refreshToken: c.refreshToken ? "••••••" : null,
  }));

  return NextResponse.json(sanitized);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const body = await req.json();
  const { pluginId, name, authType, credentials, apiBaseUrl, scopes } = body;

  if (!pluginId || !name || !authType) {
    return NextResponse.json({ error: "pluginId, name, and authType are required" }, { status: 400 });
  }

  try {
    const connection = await authManager.createConnection(workspaceId, pluginId, {
      name, authType, credentials, apiBaseUrl, scopes,
    });
    return NextResponse.json(connection, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create connection" }, { status: 400 });
  }
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const body = await req.json();
  const { id, name, credentials, apiBaseUrl, scopes, active } = body;
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  try {
    const connection = await authManager.updateConnection(workspaceId, id, {
      name, credentials, apiBaseUrl, scopes, active,
    });
    return NextResponse.json(connection);
  } catch {
    return NextResponse.json({ error: "Failed to update connection" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  await authManager.deleteConnection(workspaceId, Number(id));
  return NextResponse.json({ success: true });
}
