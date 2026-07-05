import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { verifyClientToken } from "@/lib/client-auth";
import { addClient, removeClient } from "@/lib/chat-subscriptions";

function genId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

export async function GET(req: Request) {
  // Auth: Check NextAuth session first, then client JWT
  const session = await getServerSession(authOptions);
  let wsId: number;
  let conversationId: string;

  const url = new URL(req.url);
  conversationId = url.searchParams.get("conversationId") || "";

  if (session?.user) {
    wsId = Number(session.user.workspaceId);
  } else {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response("Unauthorized", { status: 401 });
    }
    const payload = verifyClientToken(authHeader.slice(7));
    if (!payload) {
      return new Response("Invalid token", { status: 401 });
    }
    wsId = payload.workspaceId;
    if (!conversationId) {
      conversationId = `client-${payload.contactId}`;
    }
  }

  if (!conversationId) {
    return new Response("conversationId required", { status: 400 });
  }

  const stream = new ReadableStream({
    start(controller) {
      const clientId = genId();
      addClient(clientId, controller, wsId, conversationId);

      // Send initial connected event
      controller.enqueue(
        new TextEncoder().encode(
          `event: connected\ndata: ${JSON.stringify({ clientId, conversationId })}\n\n`
        )
      );

      // Keep-alive every 30s
      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(new TextEncoder().encode(": keepalive\n\n"));
        } catch {
          clearInterval(keepAlive);
          removeClient(clientId);
        }
      }, 30000);

      // Cleanup on close
      req.signal.addEventListener("abort", () => {
        clearInterval(keepAlive);
        removeClient(clientId);
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
