import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const wsId = Number((session.user as any).workspaceId);
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q");

  if (!q || !q.trim()) {
    return NextResponse.json({ contacts: [], deals: [], tickets: [], employees: [], items: [] });
  }

  const query = `%${q.trim()}%`;

  const [contacts, deals, tickets, employees, items] = await Promise.all([
    db.Contact.query()
      .where("workspaceId", "=", wsId)
      .whereRaw('(LOWER("firstName" || \' \' || "lastName") LIKE LOWER(?) OR LOWER("email") LIKE LOWER(?))', [query, query])
      .limit(20).get().catch(() => []),
    db.Deal.query()
      .where("workspaceId", "=", wsId)
      .where("title", "ILIKE", `%${q}%`)
      .limit(20).get().catch(() => []),
    db.Ticket.query()
      .where("workspaceId", "=", wsId)
      .where("subject", "ILIKE", `%${q}%`)
      .limit(20).get().catch(() => []),
    db.Employee.query()
      .where("workspaceId", "=", wsId)
      .whereRaw('(LOWER("firstName" || \' \' || "lastName") LIKE LOWER(?) OR LOWER("email") LIKE LOWER(?))', [query, query])
      .limit(20).get().catch(() => []),
    db.InventoryItem.query()
      .where("workspaceId", "=", wsId)
      .where("name", "ILIKE", `%${q}%`)
      .limit(20).get().catch(() => []),
  ]);

  return NextResponse.json({ contacts, deals, tickets, employees, items });
}
