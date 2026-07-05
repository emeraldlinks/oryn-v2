import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { signClientToken, hashAccessCode } from "@/lib/client-auth";

export async function POST(req: Request) {
  try {
    const { shortId, accessCode } = await req.json();
    if (!shortId || !accessCode) {
      return NextResponse.json({ error: "shortId and accessCode are required" }, { status: 400 });
    }

    const contact = await db.Contact.query()
      .where("shortId", "=", shortId)
      .where("accessCode", "=", hashAccessCode(accessCode))
      .first();

    if (!contact) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    if (!contact.allowClientAccess) {
      return NextResponse.json({ error: "Client access is disabled for this account" }, { status: 403 });
    }

    const token = signClientToken({
      contactId: contact.id!,
      workspaceId: contact.workspaceId,
      shortId: contact.shortId,
    });

    return NextResponse.json({
      token,
      contact: {
        id: contact.id,
        firstName: contact.firstName,
        lastName: contact.lastName,
        email: contact.email,
        company: contact.company,
        workspaceId: contact.workspaceId,
      },
    });
  } catch {
    return NextResponse.json({ error: "Authentication failed" }, { status: 500 });
  }
}
