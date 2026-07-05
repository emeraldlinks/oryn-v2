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

  const activities = await db.Activity.query()
    .preload("user")
    .where("workspaceId", "=", wsId)
    .where("contactId", "=", contactId)
    .orderBy("createdAt", "DESC")
    .limit(50)
    .get();

  // Also include calls, messages, and meetings as timeline events
  const calls = await db.Call.query()
    .where("workspaceId", "=", wsId)
    .where("contactId", "=", contactId)
    .orderBy("createdAt", "DESC")
    .limit(20)
    .get();

  const messages = await db.Message.query()
    .where("workspaceId", "=", wsId)
    .where("contactId", "=", contactId)
    .orderBy("createdAt", "DESC")
    .limit(20)
    .get();

  const meetings = await db.Meeting.query()
    .where("workspaceId", "=", wsId)
    .where("contactId", "=", contactId)
    .orderBy("createdAt", "DESC")
    .limit(20)
    .get();

  return NextResponse.json({
    activities,
    calls,
    messages,
    meetings,
  });
}
