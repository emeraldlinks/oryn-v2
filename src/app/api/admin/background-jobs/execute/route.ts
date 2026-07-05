import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const wsId = (session.user as any).workspaceId;

  const body = await req.json();
  const type = body.type as string;
  const payload = body.payload as Record<string, unknown> || {};
  const scheduledAt = body.scheduledAt as string;

  const job = await db.BackgroundJob.insert({
    workspaceId: wsId,
    userId: (session.user as any).id,
    type,
    payload,
    status: "pending",
    scheduledAt: scheduledAt || new Date().toISOString(),
    attempts: 0,
    maxAttempts: 3,
  });

  return NextResponse.json({ id: job.id, status: "scheduled" });
}
