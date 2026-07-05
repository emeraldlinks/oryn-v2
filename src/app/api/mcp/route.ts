import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

function mcpError(id: number | string | null, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function mcpResult(id: number | string | null, result: any) {
  return { jsonrpc: "2.0", id, result };
}

async function handleInitialize(_session: any, _params: any) {
  return {
    protocolVersion: "2024-11-05",
    capabilities: {
      resources: { subscribe: true, listChanged: true },
      tools: { listChanged: true },
    },
    serverInfo: { name: "Oryn MCP Server", version: "1.0.0" },
  };
}

async function handleListResources(session: any) {
  const wsId = Number((session.user as any).workspaceId);

  async function count(model: any) {
    try { return await model.count({ workspaceId: wsId }); } catch { return 0; }
  }

  const [cc, dc, tc, pc, tkc] = await Promise.all([
    count(db.Contact), count(db.Deal), count(db.Ticket),
    count(db.Project), count(db.ProjectTask),
  ]);

  return {
    resources: [
      { uri: "oryn://contacts", name: "Contacts", description: `${cc} contact records`, mimeType: "application/json" },
      { uri: "oryn://deals", name: "Deals", description: `${dc} deal records`, mimeType: "application/json" },
      { uri: "oryn://tickets", name: "Tickets", description: `${tc} support tickets`, mimeType: "application/json" },
      { uri: "oryn://projects", name: "Projects", description: `${pc} projects`, mimeType: "application/json" },
      { uri: "oryn://tasks", name: "Tasks", description: `${tkc} tasks`, mimeType: "application/json" },
      { uri: "oryn://invoices", name: "Invoices", description: "Workspace invoices", mimeType: "application/json" },
      { uri: "oryn://activity", name: "Activity Log", description: "Recent activity records", mimeType: "application/json" },
    ],
  };
}

async function handleReadResource(session: any, params: any) {
  const wsId = Number((session.user as any).workspaceId);
  const uri = params.uri as string;
  let data: any[] = [];

  const qb = (m: any) => m.query().where("workspaceId", "=", wsId).orderBy("createdAt", "DESC").limit(50);

  if (uri === "oryn://contacts") data = await qb(db.Contact).get();
  else if (uri === "oryn://deals") data = await qb(db.Deal).get();
  else if (uri === "oryn://tickets") data = await qb(db.Ticket).get();
  else if (uri === "oryn://projects") data = await qb(db.Project).get();
  else if (uri === "oryn://tasks") data = await qb(db.ProjectTask).get();
  else if (uri === "oryn://invoices") data = await qb(db.Invoice).get();
  else if (uri === "oryn://activity") data = await qb(db.Activity).get();
  else throw { code: -32602, message: `Unknown resource: ${uri}` };

  return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(data, null, 2) }] };
}

async function handleListTools() {
  return {
    tools: [
      {
        name: "search_contacts",
        description: "Search contacts by name, email, or phone",
        inputSchema: { type: "object", properties: { query: { type: "string", description: "Search query" } } },
      },
      {
        name: "get_contact",
        description: "Get a contact by ID",
        inputSchema: { type: "object", properties: { id: { type: "number", description: "Contact ID" } }, required: ["id"] },
      },
      {
        name: "create_contact",
        description: "Create a new contact",
        inputSchema: { type: "object", properties: { firstName: { type: "string" }, lastName: { type: "string" }, email: { type: "string" }, phone: { type: "string" }, company: { type: "string" } }, required: ["firstName", "lastName"] },
      },
      {
        name: "search_deals",
        description: "Search deals by title or stage",
        inputSchema: { type: "object", properties: { query: { type: "string" }, stage: { type: "string" } } },
      },
      {
        name: "get_deal",
        description: "Get a deal by ID",
        inputSchema: { type: "object", properties: { id: { type: "number" } }, required: ["id"] },
      },
      {
        name: "search_tickets",
        description: "Search support tickets by subject or status",
        inputSchema: { type: "object", properties: { query: { type: "string" }, status: { type: "string" } } },
      },
      {
        name: "get_ticket",
        description: "Get a ticket by ID with messages",
        inputSchema: { type: "object", properties: { id: { type: "number" } }, required: ["id"] },
      },
      {
        name: "create_ticket",
        description: "Create a new support ticket",
        inputSchema: { type: "object", properties: { subject: { type: "string" }, description: { type: "string" }, priority: { type: "string" }, contactId: { type: "number" } }, required: ["subject"] },
      },
      {
        name: "search_projects",
        description: "Search projects by name",
        inputSchema: { type: "object", properties: { query: { type: "string" } } },
      },
      {
        name: "list_tasks",
        description: "List tasks with optional filters",
        inputSchema: { type: "object", properties: { projectId: { type: "number" }, assigneeId: { type: "number" }, status: { type: "string" } } },
      },
      {
        name: "create_task",
        description: "Create a new task",
        inputSchema: { type: "object", properties: { title: { type: "string" }, description: { type: "string" }, projectId: { type: "number" }, assigneeId: { type: "number" }, status: { type: "string" }, dueDate: { type: "string" } }, required: ["title"] },
      },
      {
        name: "get_workspace_stats",
        description: "Get workspace summary statistics",
        inputSchema: { type: "object", properties: {} },
      },
      {
        name: "get_invoice",
        description: "Get an invoice by ID with line items",
        inputSchema: { type: "object", properties: { id: { type: "number" } }, required: ["id"] },
      },
    ],
  };
}

async function handleCallTool(session: any, params: any) {
  const wsId = Number((session.user as any).workspaceId);
  const name = params.name as string;
  const args = params.arguments || {};

  async function search(model: any, field: string, q?: string, extra?: Record<string, any>) {
    let query = model.query().where("workspaceId", "=", wsId);
    if (q) query = (query as any).where(field, "ILIKE", `%${q}%`);
    if (extra) for (const [k, v] of Object.entries(extra)) { if (v) query = query.where(k, "=", v); }
    return (await query.limit(25).get()) || [];
  }

  async function getById(model: any, id: number) {
    const item = await model.query().where("id", "=", id).where("workspaceId", "=", wsId).first();
    if (!item) throw { code: -32602, message: "Not found" };
    return item;
  }

  switch (name) {
    case "search_contacts": {
      const results = await search(db.Contact, "firstName", args.query as string);
      return { content: [{ type: "text", text: JSON.stringify(results, null, 2) }] };
    }
    case "get_contact": {
      const contact = await getById(db.Contact, Number(args.id));
      return { content: [{ type: "text", text: JSON.stringify(contact, null, 2) }] };
    }
    case "create_contact": {
      const contact = await db.Contact.insert({
        workspaceId: wsId,
        firstName: args.firstName as string,
        lastName: args.lastName as string,
        email: (args.email as string) || null,
        phone: (args.phone as string) || null,
        company: (args.company as string) || null,
      });
      return { content: [{ type: "text", text: JSON.stringify(contact, null, 2) }] };
    }
    case "search_deals": {
      const results = await search(db.Deal, "title", args.query as string, args.stage ? { stage: args.stage as string } : undefined);
      return { content: [{ type: "text", text: JSON.stringify(results, null, 2) }] };
    }
    case "get_deal": {
      const deal = await getById(db.Deal, Number(args.id));
      return { content: [{ type: "text", text: JSON.stringify(deal, null, 2) }] };
    }
    case "search_tickets": {
      const results = await search(db.Ticket, "subject", args.query as string, args.status ? { status: args.status as string } : undefined);
      return { content: [{ type: "text", text: JSON.stringify(results, null, 2) }] };
    }
    case "get_ticket": {
      const ticket = await getById(db.Ticket, Number(args.id));
      const messages = await db.TicketMessage.query().where("ticketId", "=", Number(args.id)).orderBy("createdAt", "ASC").get().catch(() => []);
      return { content: [{ type: "text", text: JSON.stringify({ ...ticket, messages }, null, 2) }] };
    }
    case "create_ticket": {
      const ticket = await db.Ticket.insert({
        workspaceId: wsId,
        subject: args.subject as string,
        description: (args.description as string) || "",
        priority: (args.priority as string) || "medium",
        status: "open",
        contactId: args.contactId ? Number(args.contactId) : null,
      });
      return { content: [{ type: "text", text: JSON.stringify(ticket, null, 2) }] };
    }
    case "search_projects": {
      const results = await search(db.Project, "name", args.query as string);
      return { content: [{ type: "text", text: JSON.stringify(results, null, 2) }] };
    }
    case "list_tasks": {
      let query = db.ProjectTask.query().where("workspaceId", "=", wsId);
      if (args.projectId) query = query.where("projectId", "=", Number(args.projectId));
      if (args.assigneeId) query = query.where("assigneeId", "=", Number(args.assigneeId));
      if (args.status) query = query.where("status", "=", args.status as string);
      const results = await query.orderBy("createdAt", "DESC").limit(50).get();
      return { content: [{ type: "text", text: JSON.stringify(results, null, 2) }] };
    }
    case "create_task": {
      const task = await db.ProjectTask.insert({
        workspaceId: wsId,
        title: args.title as string,
        description: (args.description as string) || "",
        projectId: args.projectId ? Number(args.projectId) : null,
        assigneeId: args.assigneeId ? Number(args.assigneeId) : null,
        status: (args.status as string) || "todo",
        dueDate: (args.dueDate as string) || null,
      });
      return { content: [{ type: "text", text: JSON.stringify(task, null, 2) }] };
    }
    case "get_workspace_stats": {
      async function c(m: any) { try { return await m.count({ workspaceId: wsId }); } catch { return 0; } }
      const [contacts, deals, tickets, projects, tasks] = await Promise.all([
        c(db.Contact), c(db.Deal), c(db.Ticket), c(db.Project), c(db.ProjectTask),
      ]);
      return { content: [{ type: "text", text: JSON.stringify({ contacts, deals, tickets, projects, tasks }, null, 2) }] };
    }
    case "get_invoice": {
      const invoice = await getById(db.Invoice, Number(args.id));
      const items = await db.OrderItem.query().where("invoiceId", "=", Number(args.id)).get().catch(() => []);
      return { content: [{ type: "text", text: JSON.stringify({ ...invoice, items }, null, 2) }] };
    }
    default:
      throw { code: -32602, message: `Unknown tool: ${name}` };
  }
}

// POST /api/mcp — Handle JSON-RPC messages
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json(mcpError(null, -32700, "Parse error"), { status: 400 });
  }

  const isBatch = Array.isArray(body);
  const messages = isBatch ? body : [body];
  const results: any[] = [];

  for (const msg of messages) {
    try {
      const { method, params, id } = msg;
      if (!method) { results.push(mcpError(id, -32600, "Invalid Request")); continue; }

      let result: any;
      switch (method) {
        case "initialize": result = await handleInitialize(session, params); break;
        case "resources/list": result = await handleListResources(session); break;
        case "resources/read": result = await handleReadResource(session, params); break;
        case "tools/list": result = await handleListTools(); break;
        case "tools/call": result = await handleCallTool(session, params); break;
        case "notifications/initialized": case "notifications/cancelled": result = null; break;
        default:
          results.push(mcpError(id, -32601, `Method not found: ${method}`));
          continue;
      }
      if (result !== null && id !== undefined) results.push(mcpResult(id, result));
    } catch (err: any) {
      const id = msg?.id;
      results.push(mcpError(id ?? null, err.code || -32603, err.message || "Internal error"));
    }
  }

  return NextResponse.json(isBatch ? results : results[0] || null);
}

// GET /api/mcp — SSE stream connection
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: string) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${data}\n\n`));
      };
      send("endpoint", "/api/mcp");
      send("connection", JSON.stringify({ server: "Oryn MCP Server v1.0.0", authenticated: true }));
    },
    cancel() {},
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
