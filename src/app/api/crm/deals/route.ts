import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const { searchParams } = new URL(req.url);

  let query = db.Deal.query()
    .preload("contact")
    .preload("assignee")
    .where("workspaceId", "=", wsId);

  const stage = searchParams.get("stage");
  if (stage) query = query.where("stage", "=", stage);

  const assignedTo = searchParams.get("assignedTo");
  if (assignedTo) query = query.where("assignedTo", "=", Number(assignedTo));

  const search = searchParams.get("search");
  if (search) query = query.where("title", "ILIKE", `%${search}%`);

  const deals = await query.orderBy("createdAt", "DESC").get();
  return NextResponse.json(deals);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  const deal = await db.Deal.insert({
    workspaceId: Number(session.user.workspaceId),
    contactId: body.contactId,
    title: body.title,
    value: body.value ?? 0,
    currency: body.currency || "USD",
    stage: body.stage || "lead",
    probability: body.probability ?? 10,
    expectedCloseDate: body.expectedCloseDate,
    assignedTo: body.assignedTo,
    branchId: body.branchId,
    notes: body.notes,
  });

  return NextResponse.json(deal, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const id = body.id;

  const allowed: Record<string, unknown> = {};
  const dealFields = ["contactId", "title", "value", "currency", "stage", "probability", "expectedCloseDate", "assignedTo", "branchId", "notes", "lostReason", "tags"];
  for (const field of dealFields) {
    if (body[field] !== undefined) allowed[field] = body[field];
  }

  await db.Deal.update(
    { id: Number(id), workspaceId: Number(session.user.workspaceId) },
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

  await db.Deal.delete({ id: Number(id), workspaceId: Number(session.user.workspaceId) });

  return NextResponse.json({ success: true });
}
