import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveClientAuth } from "@/lib/client-auth";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await resolveClientAuth(req);
  if (auth instanceof NextResponse) return auth;

  const wsId = auth.workspaceId;
  const { id } = await params;

  const contactId = auth.isClient
    ? auth.contactId
    : (await db.Contact.query().where("workspaceId", "=", wsId).first())?.id;

  if (!contactId) return NextResponse.json({ error: "Contact not found" }, { status: 404 });

  // Verify ticket belongs to contact
  const ticket = await db.Ticket.query().where("id", "=", Number(id)).where("workspaceId", "=", wsId).where("contactId", "=", contactId).first();
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const messages = await db.TicketMessage.query()
    .where("ticketId", "=", Number(id))
    .orderBy("createdAt", "ASC")
    .get();

  return NextResponse.json({ ticket, messages });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await resolveClientAuth(req);
  if (auth instanceof NextResponse) return auth;

  const wsId = auth.workspaceId;
  const { id } = await params;

  const contactId = auth.isClient
    ? auth.contactId
    : (await db.Contact.query().where("workspaceId", "=", wsId).first())?.id;

  if (!contactId) return NextResponse.json({ error: "Contact not found" }, { status: 404 });

  const ticket = await db.Ticket.query().where("id", "=", Number(id)).where("workspaceId", "=", wsId).where("contactId", "=", contactId).first();
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const { body } = await req.json();
  if (!body?.trim()) return NextResponse.json({ error: "Message body is required" }, { status: 400 });

  const message = await db.TicketMessage.insert({
    ticketId: Number(id),
    userId: auth.isClient ? undefined : auth.contactId || undefined,
    body,
    isFromClient: true,
  });

  // Log activity
  await db.Activity.insert({
    workspaceId: wsId,
    contactId,
    type: "ticket_reply",
    subject: `Replied to ticket #${id}`,
    body: body.slice(0, 200),
  });

  return NextResponse.json(message, { status: 201 });
}
