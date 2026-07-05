import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const wsId = (session.user as any).workspaceId;
  const config = await db.EmailConfig.get({ workspaceId: wsId });
  return NextResponse.json(config || {});
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const wsId = (session.user as any).workspaceId;
  const body = await req.json();
  const allowed = ["smtpHost", "smtpPort", "smtpUser", "smtpPass", "fromName", "fromEmail", "useEnvFallback", "imapHost", "imapPort", "imapSecure", "imapUser", "imapPass"];
  const update: Record<string, unknown> = {};
  for (const k of allowed) {
    if (body[k] !== undefined) update[k] = body[k];
  }
  const existing = await db.EmailConfig.get({ workspaceId: wsId });
  if (existing) {
    await db.EmailConfig.update({ workspaceId: wsId }, update);
  } else {
    await db.EmailConfig.insert({ workspaceId: wsId, ...update });
  }
  return NextResponse.json({ success: true });
}
