import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { verifyClientToken } from "@/lib/client-auth";
import { broadcastToConversation } from "@/lib/chat-subscriptions";
import crypto from "crypto";

function genId(): string {
  return crypto.randomBytes(12).toString("hex");
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const url = new URL(req.url);
  const wsId = session?.user
    ? Number(session.user.workspaceId)
    : url.searchParams.get("wsId") || "1";

  let query = db.ChatMessage.query().where("workspaceId", "=", Number(wsId));

  const conversationId = url.searchParams.get("conversationId");
  if (conversationId) query = query.where("conversationId", "=", conversationId);

  const contactId = url.searchParams.get("contactId");
  if (contactId) query = query.where("contactId", "=", Number(contactId));

  const visitorId = url.searchParams.get("visitorId");
  if (visitorId) query = query.where("visitorId", "=", visitorId);

  const since = url.searchParams.get("since");
  if (since) query = query.where("createdAt", ">", since);

  const messages = await query.orderBy("createdAt", "ASC").limit(100).get();
  return NextResponse.json(messages);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  let wsId = 1;
  let userId: number | undefined;
  let contactId: number | undefined;
  let sender = "visitor";

  const body = await req.json();

  if (session?.user) {
    wsId = Number(session.user.workspaceId);
    userId = Number(session.user.id);
    sender = "agent";
  } else {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const payload = verifyClientToken(authHeader.slice(7));
      if (payload) {
        wsId = payload.workspaceId;
        contactId = payload.contactId;
        sender = "client";
      }
    }
  }

  // Auto-generate conversationId if not provided
  let conversationId = body.conversationId;
  if (!conversationId) {
    if (body.contactId) {
      conversationId = `client-${body.contactId}`;
    } else if (body.visitorId) {
      conversationId = `livechat-${body.visitorId}`;
    } else if (userId && body.targetUserId) {
      // Staff-staff: deterministic conversation ID
      const ids = [userId, Number(body.targetUserId)].sort();
      conversationId = `staff-${ids[0]}-${ids[1]}`;
    } else {
      conversationId = genId();
    }
  }

  const conversationType =
    body.conversationType ||
    (conversationId.startsWith("staff-")
      ? "staff"
      : conversationId.startsWith("client-")
      ? "staff_client"
      : "livechat");

  const msg = await db.ChatMessage.insert({
    workspaceId: wsId,
    conversationId,
    conversationType,
    visitorId: body.visitorId,
    visitorName: body.visitorName,
    visitorEmail: body.visitorEmail,
    contactId: contactId || (body.contactId ? Number(body.contactId) : undefined),
    userId,
    body: body.body,
    sender: body.sender || sender,
    fileUrl: body.fileUrl,
    fileName: body.fileName,
  });

  // Broadcast to SSE subscribers
  broadcastToConversation(conversationId, wsId, "message", msg);

  return NextResponse.json(msg, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const wsId = Number(session.user.workspaceId);

  if (body.conversationId) {
    await db.ChatMessage.updateMany(
      { workspaceId: wsId, conversationId: body.conversationId, readAt: null },
      { readAt: new Date().toISOString() }
    );
  } else if (body.markAllRead) {
    await db.ChatMessage.updateMany(
      { workspaceId: wsId, readAt: null },
      { readAt: new Date().toISOString() }
    );
  } else if (body.id) {
    await db.ChatMessage.update(
      { id: Number(body.id), workspaceId: wsId },
      { readAt: new Date().toISOString() }
    );
  }

  return NextResponse.json({ success: true });
}
