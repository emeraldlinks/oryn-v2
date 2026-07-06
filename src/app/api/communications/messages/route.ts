import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const { searchParams } = new URL(req.url);

  let query = db.Message.query()
    .preload("contact")
    .where("workspaceId", "=", wsId);

  const contactId = searchParams.get("contactId");
  if (contactId) query = query.where("contactId", "=", Number(contactId));

  const channel = searchParams.get("channel");
  if (channel) query = query.where("channel", "=", channel);

  const direction = searchParams.get("direction");
  if (direction) query = query.where("direction", "=", direction);

  const messages = await query.orderBy("createdAt", "DESC").get();
  return NextResponse.json(messages);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  const message = await db.Message.insert({
    workspaceId: Number(session.user.workspaceId),
    contactId: body.contactId,
    channel: body.channel,
    direction: body.direction || "outbound",
    subject: body.subject,
    content: body.content,
    status: body.status || "sent",
    sentAt: new Date().toISOString(),
  });

  return NextResponse.json(message, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const id = body.id;

  const allowed: Record<string, unknown> = {};
  const msgFields = ["subject", "content", "status", "direction", "channel", "contactId", "fromAddress", "toAddress", "body", "readAt"];
  for (const field of msgFields) {
    if (body[field] !== undefined) allowed[field] = body[field];
  }

  await db.Message.update(
    { id: Number(id), workspaceId: Number(session.user.workspaceId) },
    allowed
  );

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  await db.Message.delete({ id: Number(id), workspaceId: Number(session.user.workspaceId) });

  return NextResponse.json({ success: true });
}
