import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const { searchParams } = new URL(req.url);
  const pluginId = searchParams.get("pluginId");

  let query = db.PluginTrigger.query().where("workspaceId", "=", workspaceId);
  if (pluginId) query = query.where("pluginId", "=", Number(pluginId));
  const triggers = await query.get();

  return NextResponse.json(triggers);
}
