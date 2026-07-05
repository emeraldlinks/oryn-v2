import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveClientAuth } from "@/lib/client-auth";

export async function POST(req: Request) {
  const auth = await resolveClientAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const contactId = auth.contactId;
    const wsId = auth.workspaceId;

    await db.Contact.update({ id: contactId }, {
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      firstName: "[deleted]",
      lastName: "[deleted]",
      email: `deleted-${contactId}@anon.oryn`,
      phone: null,
      accessCode: null,
    });

    await db.Message.update({ contactId }, { content: "[deleted]" }).catch(() => {});
    await db.Session.delete({ contactId }).catch(() => {});

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: "Deletion request failed" }, { status: 500 });
  }
}
