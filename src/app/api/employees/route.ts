import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);

  const employees = await db.Employee.query()
    .preload("user")
    .preload("branch")
    .preload("department")
    .where("workspaceId", "=", wsId)
    .orderBy("createdAt", "DESC")
    .get();

  return NextResponse.json(employees);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  const employee = await db.Employee.insert({
    workspaceId: Number(session.user.workspaceId),
    userId: body.userId,
    branchId: body.branchId,
    departmentId: body.departmentId,
    jobTitle: body.jobTitle,
    salary: body.salary,
    startDate: body.startDate || new Date().toISOString(),
  });

  return NextResponse.json(employee, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { id: _id } = body;

  const allowed: Record<string, unknown> = {};
  if (body.branchId !== undefined) allowed.branchId = body.branchId;
  if (body.departmentId !== undefined) allowed.departmentId = body.departmentId;
  if (body.jobTitle !== undefined) allowed.jobTitle = body.jobTitle;
  if (body.salary !== undefined) allowed.salary = body.salary;
  if (body.startDate !== undefined) allowed.startDate = body.startDate;

  await db.Employee.update(
    { id: Number(_id), workspaceId: Number(session.user.workspaceId) },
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

  await db.Employee.delete({ id: Number(id), workspaceId: Number(session.user.workspaceId) });

  return NextResponse.json({ success: true });
}
