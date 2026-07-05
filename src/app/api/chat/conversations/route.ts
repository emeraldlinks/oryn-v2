import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { verifyClientToken } from "@/lib/client-auth";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const url = new URL(req.url);
  const isClientAuth = url.searchParams.get("client") === "true";

  let wsId: number;
  let contactId: number | undefined;
  let userId: number | undefined;

  if (isClientAuth) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const payload = verifyClientToken(authHeader.slice(7));
    if (!payload) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }
    wsId = payload.workspaceId;
    contactId = payload.contactId;
  } else if (session?.user) {
    wsId = Number(session.user.workspaceId);
    userId = Number(session.user.id);
  } else {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get distinct conversations with last message
  // SlintORM doesn't support GROUP BY, so we fetch all messages and aggregate
  let query = db.ChatMessage.query().where("workspaceId", "=", wsId);

  if (contactId) {
    query = query.where("contactId", "=", contactId);
  } else if (userId) {
    // Fetch all messages for the workspace
    query = query.whereRaw(
      '("conversationType" = \'livechat\' OR "conversationType" = \'staff_client\' OR ("conversationType" = \'staff\' AND ("conversationId" LIKE ? OR "conversationId" LIKE ?)))',
      [`staff-${userId}-%`, `staff-%-${userId}`]
    );
  }

  const allMessages = await query.orderBy("createdAt", "DESC").get();

  // Group by conversationId, take most recent message per conversation
  const convoMap = new Map<string, any>();
  for (const msg of allMessages) {
    const key = msg.conversationId;
    if (!convoMap.has(key)) {
      // Get unread count for this conversation
      const unread = allMessages.filter(
        (m) => m.conversationId === key && !m.readAt && m.sender !== "agent"
      ).length;

      convoMap.set(key, {
        conversationId: key,
        conversationType: msg.conversationType,
        lastMessage: msg.body,
        lastSender: msg.sender,
        lastTime: msg.createdAt,
        visitorName: msg.visitorName,
        visitorEmail: msg.visitorEmail,
        contactId: msg.contactId,
        userId: msg.userId,
        unread,
      });
    }
  }

  const conversations = Array.from(convoMap.values());

  // For staff_client conversations, fetch contact names
  if (!contactId && userId) {
    const contactIds = conversations
      .filter((c) => c.contactId)
      .map((c) => c.contactId);
    if (contactIds.length > 0) {
      const contacts = await db.Contact.query()
        .whereIn("id", contactIds)
        .get();
      const contactMap = new Map(contacts.map((c: any) => [c.id, c]));
      for (const convo of conversations) {
        if (convo.contactId && contactMap.has(convo.contactId)) {
          const c = contactMap.get(convo.contactId);
          convo.visitorName = `${c.firstName} ${c.lastName}`;
        }
      }
    }
  }

  return NextResponse.json(conversations);
}
