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

  // Clients only see files shared with them; org staff see all
  const query = db.ContactFile.query()
    .preload("uploadedByUser")
    .where("workspaceId", "=", wsId)
    .where("contactId", "=", contactId);

  if (auth.isClient) {
    query.where("isSharedWithClient", "=", true);
  }

  const files = await query.orderBy("createdAt", "DESC").get();
  return NextResponse.json(files);
}

export async function POST(req: Request) {
  const auth = await resolveClientAuth(req);
  if (auth instanceof NextResponse) return auth;

  if (auth.isClient) {
    return NextResponse.json({ error: "Clients cannot upload files" }, { status: 403 });
  }

  const wsId = auth.workspaceId;
  const body = await req.json();

  if (!body.contactId || !body.fileName || !body.fileUrl) {
    return NextResponse.json({ error: "contactId, fileName, and fileUrl are required" }, { status: 400 });
  }

  const file = await db.ContactFile.insert({
    workspaceId: wsId,
    contactId: Number(body.contactId),
    fileName: body.fileName,
    fileType: body.fileType || "unknown",
    fileSize: body.fileSize || undefined,
    fileUrl: body.fileUrl,
    uploadedBy: "org",
    uploadedById: body.uploadedById || undefined,
    description: body.description || "",
    isSharedWithClient: body.isSharedWithClient !== false,
  });

  // Log activity
  await db.Activity.insert({
    workspaceId: wsId,
    contactId: Number(body.contactId),
    userId: body.uploadedById || undefined,
    type: "file_shared",
    subject: "File shared",
    body: `File "${body.fileName}" shared with client`,
  });

  return NextResponse.json(file, { status: 201 });
}
