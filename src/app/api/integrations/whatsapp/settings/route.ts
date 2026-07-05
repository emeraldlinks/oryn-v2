import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const config = await db.WhatsAppConfig.query()
    .where("workspaceId", "=", workspaceId)
    .first();
  if (!config) return NextResponse.json({ configured: false });

  return NextResponse.json({
    configured: true,
    phoneNumberId: config.phoneNumberId,
    businessPhoneNumber: config.businessPhoneNumber,
    active: config.active,
    webhookVerifiedAt: config.webhookVerifiedAt,
    verifyToken: config.verifyToken,
  });
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const body = await req.json();
  const { phoneNumberId, accessToken, businessPhoneNumber, verifyToken, webhookSecret } = body;

  if (!phoneNumberId || !accessToken || !businessPhoneNumber) {
    return NextResponse.json({ error: "phoneNumberId, accessToken, and businessPhoneNumber are required" }, { status: 400 });
  }

  const existing = await db.WhatsAppConfig.query()
    .where("workspaceId", "=", workspaceId)
    .first();

  if (existing) {
    await db.WhatsAppConfig.update(
      { id: existing.id, workspaceId },
      { phoneNumberId, accessToken, businessPhoneNumber, verifyToken, webhookSecret, active: true }
    );
  } else {
    await db.WhatsAppConfig.insert({
      workspaceId,
      phoneNumberId,
      accessToken,
      businessPhoneNumber,
      verifyToken,
      webhookSecret,
      active: true,
    });
  }

  return NextResponse.json({ success: true });
}

export async function DELETE() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = Number((session.user as any).workspaceId);

  const existing = await db.WhatsAppConfig.query()
    .where("workspaceId", "=", workspaceId)
    .first();
  if (existing) {
    await db.WhatsAppConfig.delete({ id: existing.id, workspaceId });
  }

  return NextResponse.json({ success: true });
}
