import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveClientAuth } from "@/lib/client-auth";

export async function GET(req: Request) {
  const auth = await resolveClientAuth(req);
  if (auth instanceof NextResponse) return auth;

  const wsId = auth.workspaceId;
  const contactId = auth.isClient
    ? auth.contactId
    : (await db.Contact.query().where("workspaceId", "=", wsId).first())?.id;

  if (!contactId) return NextResponse.json([]);

  const tickets = await db.Ticket.query()
    .where("workspaceId", "=", wsId)
    .where("contactId", "=", contactId)
    .orderBy("createdAt", "DESC").get();
  return NextResponse.json(tickets);
}

export async function POST(req: Request) {
  const auth = await resolveClientAuth(req);
  if (auth instanceof NextResponse) return auth;

  const wsId = auth.workspaceId;
  const contactId = auth.isClient
    ? auth.contactId
    : (await db.Contact.query().where("workspaceId", "=", wsId).first())?.id;

  if (!contactId) return NextResponse.json({ error: "Contact not found" }, { status: 404 });

  const json = await req.json();
  const ticket = await db.Ticket.insert({
    workspaceId: wsId,
    contactId,
    subject: json.subject,
    status: "open",
    priority: "medium",
  });

  // If body provided, create initial ticket message
  if (json.body?.trim()) {
    await db.TicketMessage.insert({
      ticketId: ticket.id!,
      body: json.body.trim(),
      isFromClient: auth.isClient,
    });
  }

  // Log activity
  await db.Activity.insert({
    workspaceId: wsId,
    contactId,
    userId: auth.isClient ? undefined : auth.contactId || undefined,
    type: "ticket_created",
    subject: "Support ticket created",
    body: `Ticket #${ticket.id}: ${json.subject}`,
  });

  return NextResponse.json(ticket, { status: 201 });
}
