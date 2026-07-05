import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveClientAuth } from "@/lib/client-auth";

export async function POST(req: Request) {
  const auth = await resolveClientAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const contactId = auth.contactId;
    const contact = await db.Contact.query().where("id", "=", contactId).first();
    if (!contact) return NextResponse.json({ error: "Contact not found" }, { status: 404 });

    const [invoices, orders, tickets, messages, activities] = await Promise.all([
      db.Invoice.query().where("contactId", "=", contactId).get().catch(() => []),
      db.Order.query().where("contactId", "=", contactId).get().catch(() => []),
      db.Ticket.query().where("contactId", "=", contactId).get().catch(() => []),
      db.Message.query().where("contactId", "=", contactId).get().catch(() => []),
      db.Activity.query().where("contactId", "=", contactId).get().catch(() => []),
    ]);

    const exportData = {
      exportedAt: new Date().toISOString(),
      contact,
      invoices,
      orders,
      tickets,
      messages,
      activities,
    };

    return NextResponse.json(exportData);
  } catch (err: any) {
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
