interface SSEClient {
  id: string;
  controller: ReadableStreamDefaultController;
  workspaceId: number;
  conversationId: string;
}

const clients = new Map<string, SSEClient>();

export function addClient(
  id: string,
  controller: ReadableStreamDefaultController,
  workspaceId: number,
  conversationId: string
) {
  clients.set(id, { id, controller, workspaceId, conversationId });
}

export function removeClient(id: string) {
  clients.delete(id);
}

export function broadcastToConversation(
  conversationId: string,
  workspaceId: number,
  event: string,
  data: unknown
) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [, client] of clients) {
    if (client.conversationId === conversationId && client.workspaceId === workspaceId) {
      try {
        client.controller.enqueue(new TextEncoder().encode(msg));
      } catch {
        clients.delete(client.id);
      }
    }
  }
}

export function broadcastToWorkspace(
  workspaceId: number,
  event: string,
  data: unknown
) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [, client] of clients) {
    if (client.workspaceId === workspaceId) {
      try {
        client.controller.enqueue(new TextEncoder().encode(msg));
      } catch {
        clients.delete(client.id);
      }
    }
  }
}
