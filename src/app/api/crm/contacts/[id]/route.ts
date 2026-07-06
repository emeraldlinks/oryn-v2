import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const contactId = Number((await params).id);

  const contact = await db.Contact.query()
    .preload("assignee")
    .preload("deals")
    .where("id", "=", contactId)
    .where("workspaceId", "=", wsId)
    .first();

  if (!contact) {
    return NextResponse.json({ error: "Contact not found" }, { status: 404 });
  }

  const [activities, tickets, messages, calls, meetings] = await Promise.all([
    db.Activity.query()
      .preload("user")
      .preload("deal")
      .where("contactId", "=", contactId)
      .where("workspaceId", "=", wsId)
      .orderBy("createdAt", "DESC")
      .limit(50)
      .get(),
    db.Ticket.query()
      .preload("assignee")
      .preload("messages")
      .where("contactId", "=", contactId)
      .where("workspaceId", "=", wsId)
      .orderBy("createdAt", "DESC")
      .get(),
    db.Message.query()
      .where("contactId", "=", contactId)
      .where("workspaceId", "=", wsId)
      .orderBy("createdAt", "DESC")
      .limit(50)
      .get(),
    db.Call.query()
      .preload("user")
      .where("contactId", "=", contactId)
      .where("workspaceId", "=", wsId)
      .orderBy("createdAt", "DESC")
      .limit(50)
      .get(),
    db.Meeting.query()
      .preload("user")
      .where("contactId", "=", contactId)
      .where("workspaceId", "=", wsId)
      .orderBy("createdAt", "DESC")
      .limit(50)
      .get(),
  ]);

  return NextResponse.json({
    contact,
    activities,
    tickets,
    messages,
    calls,
    meetings,
  });
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const contactId = Number((await params).id);
  const wsId = Number(session.user.workspaceId);

  const allowed: Record<string, unknown> = {};
  const contactFields = ["firstName", "lastName", "email", "phone", "company", "title", "source", "status", "assignedTo", "tags", "customFields", "notes", "contactManagerId", "branchId"];
  for (const field of contactFields) {
    if (body[field] !== undefined) allowed[field] = body[field];
  }

  await db.Contact.update({ id: contactId, workspaceId: wsId }, allowed);

  const updated = await db.Contact.query()
    .preload("assignee")
    .preload("deals")
    .where("id", "=", contactId)
    .first();

  return NextResponse.json(updated);
}
