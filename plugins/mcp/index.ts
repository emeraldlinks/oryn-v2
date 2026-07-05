import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

export const manifest: PluginManifest = {
  name: "mcp",
  displayName: "MCP Server",
  version: "1.0.0",
  description: "Model Context Protocol server — lets Claude Desktop, Cursor, Cline, and other MCP-compatible AI apps connect directly to your workspace data. Exposes contacts, deals, tickets, projects, tasks, invoices, and more as MCP resources and tools.",
  author: "Oryn",
  permissions: [
    "contacts:read", "contacts:write",
    "tickets:read", "tickets:write",
    "deals:read",
    "projects:read", "tasks:read", "tasks:write",
    "files:read",
    "invoices:read",
    "messages:read", "messages:write",
    "settings:read",
  ],
  actions: [
    { name: "search_contacts", displayName: "Search Contacts", description: "Search contacts by name, email, or phone", inputFields: [{ key: "query", label: "Query", type: "text", required: false }] },
    { name: "get_contact", displayName: "Get Contact", description: "Get a contact by ID", inputFields: [{ key: "id", label: "Contact ID", type: "text", required: true }] },
    { name: "create_contact", displayName: "Create Contact", description: "Create a new contact", inputFields: [{ key: "firstName", label: "First Name", type: "text", required: true }, { key: "lastName", label: "Last Name", type: "text", required: true }, { key: "email", label: "Email", type: "text", required: false }, { key: "phone", label: "Phone", type: "text", required: false }, { key: "company", label: "Company", type: "text", required: false }] },
    { name: "search_deals", displayName: "Search Deals", description: "Search deals by title or stage", inputFields: [{ key: "query", label: "Query", type: "text", required: false }, { key: "stage", label: "Stage", type: "text", required: false }] },
    { name: "get_deal", displayName: "Get Deal", description: "Get a deal by ID", inputFields: [{ key: "id", label: "Deal ID", type: "text", required: true }] },
    { name: "search_tickets", displayName: "Search Tickets", description: "Search support tickets by subject or status", inputFields: [{ key: "query", label: "Query", type: "text", required: false }, { key: "status", label: "Status", type: "text", required: false }] },
    { name: "get_ticket", displayName: "Get Ticket", description: "Get a ticket by ID with messages", inputFields: [{ key: "id", label: "Ticket ID", type: "text", required: true }] },
    { name: "create_ticket", displayName: "Create Ticket", description: "Create a new support ticket", inputFields: [{ key: "subject", label: "Subject", type: "text", required: true }, { key: "description", label: "Description", type: "textarea", required: false }, { key: "priority", label: "Priority", type: "text", required: false }, { key: "contactId", label: "Contact ID", type: "text", required: false }] },
    { name: "search_projects", displayName: "Search Projects", description: "Search projects by name", inputFields: [{ key: "query", label: "Query", type: "text", required: false }] },
    { name: "list_tasks", displayName: "List Tasks", description: "List tasks with optional filters", inputFields: [{ key: "projectId", label: "Project ID", type: "text", required: false }, { key: "assigneeId", label: "Assignee ID", type: "text", required: false }, { key: "status", label: "Status", type: "text", required: false }] },
    { name: "create_task", displayName: "Create Task", description: "Create a new task", inputFields: [{ key: "title", label: "Title", type: "text", required: true }, { key: "description", label: "Description", type: "textarea", required: false }, { key: "projectId", label: "Project ID", type: "text", required: false }, { key: "assigneeId", label: "Assignee ID", type: "text", required: false }, { key: "status", label: "Status", type: "text", required: false }, { key: "dueDate", label: "Due Date", type: "text", required: false }] },
    { name: "get_workspace_stats", displayName: "Workspace Stats", description: "Get workspace summary statistics", inputFields: [] },
    { name: "get_invoice", displayName: "Get Invoice", description: "Get an invoice by ID with line items", inputFields: [{ key: "id", label: "Invoice ID", type: "text", required: true }] },
  ],
  triggers: [],
  auth: [{
    type: "apikey",
    label: "API Key",
    description: "API key for external apps to connect via MCP protocol",
    fields: [{ key: "apiKey", label: "API Key", type: "password", required: true }],
  }],
  configSchema: {
    type: "object",
    properties: {
      apiKey: { type: "string", description: "API key for external apps to authenticate" },
      allowedOrigins: { type: "string", description: "Comma-separated allowed origin URLs" },
    },
  },
};

export default class MCPPlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("MCP Server plugin loaded with 13 workflow actions", "info");

    this.registerAction("search_contacts", async (ctx, params) => {
      const q = params.query as string;
      let qb = ctx.db.Contact.query().where("workspaceId", "=", ctx.workspaceId);
      if (q) qb = qb.where("firstName", "ILIKE", `%${q}%`);
      const results = await qb.limit(25).get();
      return { count: results.length, results };
    });

    this.registerAction("get_contact", async (ctx, params) => {
      const contact = await ctx.db.Contact.query().where("id", "=", Number(params.id)).where("workspaceId", "=", ctx.workspaceId).first();
      if (!contact) throw new Error("Contact not found");
      return contact;
    });

    this.registerAction("create_contact", async (ctx, params) => {
      const contact = await ctx.db.Contact.insert({
        workspaceId: ctx.workspaceId,
        firstName: params.firstName as string,
        lastName: params.lastName as string,
        email: (params.email as string) || null,
        phone: (params.phone as string) || null,
        company: (params.company as string) || null,
      });
      return contact;
    });

    this.registerAction("search_deals", async (ctx, params) => {
      const q = params.query as string;
      const stage = params.stage as string;
      let qb = ctx.db.Deal.query().where("workspaceId", "=", ctx.workspaceId);
      if (q) qb = qb.where("title", "ILIKE", `%${q}%`);
      if (stage) qb = qb.where("stage", "=", stage);
      const results = await qb.limit(25).get();
      return { count: results.length, results };
    });

    this.registerAction("get_deal", async (ctx, params) => {
      const deal = await ctx.db.Deal.query().where("id", "=", Number(params.id)).where("workspaceId", "=", ctx.workspaceId).first();
      if (!deal) throw new Error("Deal not found");
      return deal;
    });

    this.registerAction("search_tickets", async (ctx, params) => {
      const q = params.query as string;
      const status = params.status as string;
      let qb = ctx.db.Ticket.query().where("workspaceId", "=", ctx.workspaceId);
      if (q) qb = qb.where("subject", "ILIKE", `%${q}%`);
      if (status) qb = qb.where("status", "=", status);
      const results = await qb.limit(25).get();
      return { count: results.length, results };
    });

    this.registerAction("get_ticket", async (ctx, params) => {
      const ticket = await ctx.db.Ticket.query().where("id", "=", Number(params.id)).where("workspaceId", "=", ctx.workspaceId).first();
      if (!ticket) throw new Error("Ticket not found");
      const messages = await ctx.db.TicketMessage.query().where("ticketId", "=", Number(params.id)).orderBy("createdAt", "ASC").get().catch(() => []);
      return { ...ticket, messages };
    });

    this.registerAction("create_ticket", async (ctx, params) => {
      const ticket = await ctx.db.Ticket.insert({
        workspaceId: ctx.workspaceId,
        subject: params.subject as string,
        description: (params.description as string) || "",
        priority: (params.priority as string) || "medium",
        status: "open",
        contactId: params.contactId ? Number(params.contactId) : null,
      });
      return ticket;
    });

    this.registerAction("search_projects", async (ctx, params) => {
      const q = params.query as string;
      let qb = ctx.db.Project.query().where("workspaceId", "=", ctx.workspaceId);
      if (q) qb = qb.where("name", "ILIKE", `%${q}%`);
      const results = await qb.limit(25).get();
      return { count: results.length, results };
    });

    this.registerAction("list_tasks", async (ctx, params) => {
      let qb = ctx.db.ProjectTask.query().where("workspaceId", "=", ctx.workspaceId);
      if (params.projectId) qb = qb.where("projectId", "=", Number(params.projectId));
      if (params.assigneeId) qb = qb.where("assigneeId", "=", Number(params.assigneeId));
      if (params.status) qb = qb.where("status", "=", params.status as string);
      const results = await qb.orderBy("createdAt", "DESC").limit(50).get();
      return { count: results.length, results };
    });

    this.registerAction("create_task", async (ctx, params) => {
      const task = await ctx.db.ProjectTask.insert({
        workspaceId: ctx.workspaceId,
        title: params.title as string,
        description: (params.description as string) || "",
        projectId: params.projectId ? Number(params.projectId) : null,
        assigneeId: params.assigneeId ? Number(params.assigneeId) : null,
        status: (params.status as string) || "todo",
        dueDate: (params.dueDate as string) || null,
      });
      return task;
    });

    this.registerAction("get_workspace_stats", async (ctx) => {
      async function c(m: any) { try { return await m.count({ workspaceId: ctx.workspaceId }); } catch { return 0; } }
      const [contacts, deals, tickets, projects, tasks] = await Promise.all([
        c(ctx.db.Contact), c(ctx.db.Deal), c(ctx.db.Ticket), c(ctx.db.Project), c(ctx.db.ProjectTask),
      ]);
      return { contacts, deals, tickets, projects, tasks };
    });

    this.registerAction("get_invoice", async (ctx, params) => {
      const invoice = await ctx.db.Invoice.query().where("id", "=", Number(params.id)).where("workspaceId", "=", ctx.workspaceId).first();
      if (!invoice) throw new Error("Invoice not found");
      const items = await ctx.db.OrderItem.query().where("invoiceId", "=", Number(params.id)).get().catch(() => []);
      return { ...invoice, items };
    });
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("MCP Server installed with 13 workflow-ready actions. Configure an API key in plugin settings, then connect from Claude Desktop, Cursor, or any MCP client.", "info");
  }

  async onUnload(_context: PluginContext): Promise<void> {
  }
}
