import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const wsId = Number((session.user as any).workspaceId);

    const id = Number((await params).id);
    const invoice = await db.Invoice.query()
      .where("id", "=", id)
      .where("workspaceId", "=", wsId)
      .first();
    if (!invoice) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const contact = await db.Contact.query().where("id", "=", invoice.contactId).first();
    const workspace = await db.Workspace.query().where("id", "=", invoice.workspaceId).first();

    return NextResponse.json({
      ...invoice,
      contact,
      workspaceName: workspace?.name,
    });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
