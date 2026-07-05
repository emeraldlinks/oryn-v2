import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveClientAuth } from "@/lib/client-auth";

export async function GET(req: Request) {
  const auth = await resolveClientAuth(req);
  if (auth instanceof NextResponse) return auth;

  const wsId = auth.workspaceId;

  let contactId: number | undefined;
  let contact: any = null;

  if (auth.isClient) {
    contactId = auth.contactId;
    contact = await db.Contact.query().where("id", "=", contactId).where("workspaceId", "=", wsId).first();
  } else {
    // Employee/admin viewing — resolve via email
    const sessionContact = await db.Contact.query().where("workspaceId", "=", wsId).first();
    if (sessionContact) {
      contactId = sessionContact.id;
      contact = sessionContact;
    }
  }

  const orderCount = contactId ? await db.Order.count({ workspaceId: wsId, contactId }) : 0;
  const invoiceCount = contactId ? await db.Invoice.count({ workspaceId: wsId, contactId }) : 0;
  const ticketCount = contactId ? await db.Ticket.count({ workspaceId: wsId, contactId }) : 0;
  const fileCount = contactId
    ? await db.ContactFile.count({ workspaceId: wsId, contactId, isSharedWithClient: true })
    : 0;
  const activityCount = contactId ? await db.Activity.count({ workspaceId: wsId, contactId }) : 0;

  const orders = contactId
    ? await db.Order.query().where("workspaceId", "=", wsId).where("contactId", "=", contactId).orderBy("createdAt", "DESC").limit(5).get()
    : [];

  const recentActivity = contactId
    ? await db.Activity.query().where("workspaceId", "=", wsId).where("contactId", "=", contactId).orderBy("createdAt", "DESC").limit(5).get()
    : [];

  return NextResponse.json({
    contact: contact || null,
    contactId,
    stats: {
      activeOrders: orderCount,
      openInvoices: invoiceCount,
      supportTickets: ticketCount,
      sharedFiles: fileCount,
      totalActivities: activityCount,
    },
    recentOrders: orders,
    recentActivity,
  });
}
