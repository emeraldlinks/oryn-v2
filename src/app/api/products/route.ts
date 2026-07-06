import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const { searchParams } = new URL(req.url);

  let query = db.Product.query().where("workspaceId", "=", wsId);

  const category = searchParams.get("category");
  if (category) query = query.where("category", "=", category);

  const search = searchParams.get("search");
  if (search) {
    query = query.whereRaw(
      '(LOWER("name") LIKE LOWER(?) OR LOWER("sku") LIKE LOWER(?))',
      [`%${search}%`, `%${search}%`]
    );
  }

  const products = await query.orderBy("createdAt", "DESC").get();
  return NextResponse.json(products);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const wsId = Number(session.user.workspaceId);

  const product = await db.Product.insert({
    workspaceId: wsId,
    name: body.name,
    sku: body.sku,
    description: body.description,
    price: body.price ?? 0,
    currency: body.currency || "USD",
    stock: body.stock ?? 0,
    category: body.category,
    imageUrl: body.imageUrl,
    isService: body.isService || false,
  });

  return NextResponse.json(product, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const id = body.id;

  const allowed: Record<string, unknown> = {};
  const productFields = ["name", "sku", "description", "price", "currency", "stock", "category", "imageUrl", "isService", "taxRate", "unit", "minStock"];
  for (const field of productFields) {
    if (body[field] !== undefined) allowed[field] = body[field];
  }

  await db.Product.update(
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

  await db.Product.delete({ id: Number(id), workspaceId: Number(session.user.workspaceId) });

  return NextResponse.json({ success: true });
}
