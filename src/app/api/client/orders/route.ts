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

  const orders = await db.Order.query()
    .preload("items")
    .where("workspaceId", "=", wsId)
    .where("contactId", "=", contactId)
    .orderBy("createdAt", "DESC").get();
  return NextResponse.json(orders);
}
