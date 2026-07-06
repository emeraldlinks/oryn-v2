import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import crypto from "crypto";

function generateShortId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let id = "";
  for (let i = 0; i < 8; i++) {
    id += chars[crypto.randomInt(chars.length)];
  }
  return id;
}

function hashAccessCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function generateAccessCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(chars.length)];
  }
  return code;
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const { searchParams } = new URL(req.url);

  let query = db.Contact.query()
    .preload("assignee")
    .preload("contactManager")
    .preload("deals")
    .where("workspaceId", "=", wsId);

  const status = searchParams.get("status");
  if (status) query = query.where("status", "=", status);

  const assignedTo = searchParams.get("assignedTo");
  if (assignedTo) query = query.where("assignedTo", "=", Number(assignedTo));

  const search = searchParams.get("search");
  if (search) {
    const q = `%${search}%`;
    query = query.whereRaw(
      '(LOWER("firstName" || \' \' || "lastName") LIKE LOWER(?) OR LOWER("email") LIKE LOWER(?) OR LOWER("company") LIKE LOWER(?))',
      [q, q, q]
    );
  }

  const contacts = await query.orderBy("createdAt", "DESC").get();
  return NextResponse.json(contacts);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = Number(session.user.id);
  const userRole = session.user.role as string;
  const wsId = Number(session.user.workspaceId);
  const body = await req.json();

  // Ensure unique shortId
  let shortId = generateShortId();
  let attempts = 0;
  while (attempts < 10) {
    const existing = await db.Contact.query().where("workspaceId", "=", wsId).where("shortId", "=", shortId).first();
    if (!existing) break;
    shortId = generateShortId();
    attempts++;
  }

  const accessCode = generateAccessCode();
  const hashedCode = hashAccessCode(accessCode);

  // Auto-assign contact manager
  let contactManagerId: number | undefined;
  if (userRole === "admin" || userRole === "superadmin") {
    // Pick a random manager or employee
    const candidates = await db.User.query()
      .where("workspaceId", "=", wsId)
      .where("role", "in", ["manager", "employee"])
      .get();
    if (candidates.length > 0) {
      contactManagerId = candidates[crypto.randomInt(candidates.length)].id!;
    }
  } else {
    // The creator becomes the contact manager
    contactManagerId = userId;
  }

  const contact = await db.Contact.insert({
    workspaceId: wsId,
    firstName: body.firstName,
    lastName: body.lastName,
    email: body.email,
    phone: body.phone,
    company: body.company,
    title: body.title,
    source: body.source || "direct",
    status: body.status || "lead",
    assignedTo: body.assignedTo,
    tags: body.tags,
    customFields: body.customFields,
    shortId,
    accessCode: hashedCode,
    contactManagerId,
    allowClientAccess: true,
    clientAccessChangedAt: new Date().toISOString(),
  });

  return NextResponse.json({
    ...contact,
    _plainAccessCode: accessCode,
    _shortId: shortId,
  }, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const body = await req.json();
  const id = body.id;

  const allowed: Record<string, unknown> = {};
  const contactFields = ["firstName", "lastName", "email", "phone", "company", "title", "source", "status", "assignedTo", "tags", "customFields", "notes", "contactManagerId", "branchId"];
  for (const field of contactFields) {
    if (body[field] !== undefined) allowed[field] = body[field];
  }

  await db.Contact.update(
    { id: Number(id), workspaceId: wsId },
    allowed
  );

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  await db.Contact.delete({ id: Number(id), workspaceId: Number(session.user.workspaceId) });

  return NextResponse.json({ success: true });
}
