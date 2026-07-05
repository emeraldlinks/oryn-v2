import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashAccessCode, verifyClientToken } from "@/lib/client-auth";

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = verifyClientToken(authHeader.slice(7));
    if (!payload) {
      return NextResponse.json({ error: "Invalid or expired token" }, { status: 401 });
    }

    const { currentCode, newCode } = await req.json();
    if (!currentCode || !newCode) {
      return NextResponse.json({ error: "currentCode and newCode are required" }, { status: 400 });
    }

    if (newCode.length < 4) {
      return NextResponse.json({ error: "New access code must be at least 4 characters" }, { status: 400 });
    }

    const contact = await db.Contact.query()
      .where("id", "=", payload.contactId)
      .where("workspaceId", "=", payload.workspaceId)
      .first();

    if (!contact) {
      return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    }

    // Verify current code matches stored hash
    if (hashAccessCode(currentCode) !== contact.accessCode) {
      return NextResponse.json({ error: "Current access code is incorrect" }, { status: 403 });
    }

    await db.Contact.update(
      { id: contact.id!, workspaceId: contact.workspaceId },
      { accessCode: hashAccessCode(newCode), clientAccessChangedAt: new Date().toISOString() }
    );

    return NextResponse.json({ success: true, message: "Access code changed successfully" });
  } catch {
    return NextResponse.json({ error: "Failed to change access code" }, { status: 500 });
  }
}
