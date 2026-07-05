import type { ActionDefinition, ActionContext } from "./types";
import { hasMinRole, checkFeatureFlag } from "./types";
import { db } from "@/lib/db";
import { pluginRegistry } from "@/lib/plugin-system/registry";
import { pluginExecutor } from "@/lib/plugin-system/executor";

type ActionHandler = (params: Record<string, unknown>, ctx: ActionContext) => Promise<unknown>;

const handlers: Record<string, ActionHandler> = {};
const forbiddenActions = new Set(["delete_user", "delete_account", "destroy_workspace"]);

function register(type: string, handler: ActionHandler) {
  handlers[type] = handler;
}

function checkPermission(ctx: ActionContext, def: ActionDefinition): void {
  if (forbiddenActions.has(def.type)) {
    throw new Error("This action is not permitted.");
  }
  if (!hasMinRole(ctx.userRole, def.minRole)) {
    throw new Error(`Your role (${ctx.userRole}) does not have permission to perform "${def.type}". Requires at least: ${def.minRole}.`);
  }
  if (def.requiredFeature && !checkFeatureFlag(ctx, def.requiredFeature)) {
    throw new Error(`"${def.type}" is disabled for this workspace. The ${def.requiredFeature} feature is not enabled.`);
  }
}

// ─── Document Generation Actions ───

register("create_document", async (p, ctx) => {
  const { generateHtmlReport } = await import("@/lib/document-gen");
  const profile = await db.CompanyProfile.get({ workspaceId: ctx.wsId }).catch(() => null);
  const type = (p.type as string) || "report";
  const title = (p.title as string) || "Document";
  const sections = (Array.isArray(p.sections) ? p.sections : [{ title: "Content", findings: [String(p.content || "")] }]) as any[];
  const tables = p.tables as any[] | undefined;
  const content = { title, summary: p.summary as string, sections, tables, type: type as any, recipientName: p.recipientName as string, recipientAddress: p.recipientAddress as string };
  const html = generateHtmlReport(content, profile);
  const entity = await db.Document.insert({
    workspaceId: ctx.wsId, title, type, status: "draft",
    contentJson: { title, summary: p.summary, sections, tables, type, recipientName: p.recipientName, recipientAddress: p.recipientAddress } as any,
  });
  const formats = ["pdf", "html", "csv", "xlsx"];
  return { ...entity, _downloadUrl: `/api/admin/documents/generate`, _entityType: "document", _entityId: entity?.id, _navigateTo: `/admin/documents`, contentPreview: html.slice(0, 500) };
});

register("download_document", async (p, ctx) => {
  return { download: true, url: "/api/admin/documents/generate", params: { format: p.format || "pdf", title: p.title || "Document", content: p.content, filename: p.filename, headers: p.headers, rows: p.rows } };
});

register("email_document", async (p, ctx) => {
  const { sendEmailViaWorkspace, emailTemplateHtml } = await import("@/lib/email-sender");
  const profile = await db.CompanyProfile.get({ workspaceId: ctx.wsId }).catch(() => null);
  const { generatePdf } = await import("@/lib/document-gen");
  const content = { title: (p.title as string) || "Document", summary: p.summary as string, sections: (p.sections || []) as any[], recipientName: p.recipientName as string };
  const pdf = await generatePdf(content, profile);
  const result = await sendEmailViaWorkspace(ctx.wsId, {
    to: p.to as string, subject: (p.subject as string) || (p.title as string) || "Document",
    html: emailTemplateHtml({ content: (p.body as string) || `Please find attached: ${p.title}`, companyName: profile?.companyName, brandColor: profile?.brandColor }),
    attachments: [{ filename: `${(p.filename || p.title || "document").toString().toLowerCase().replace(/\s+/g, "-")}.pdf`, content: pdf }],
  });
  await db.Message.insert({
    workspaceId: ctx.wsId, channel: "email", direction: "outbound",
    fromAddress: ctx.userEmail, toAddress: p.to as string,
    subject: (p.subject as string) || (p.title as string) || "Document",
    body: (p.body as string) || "",
    status: result.success ? "sent" : "failed",
  });
  return result;
});

register("create_report_pdf", async (p, ctx) => {
  const { generatePdf } = await import("@/lib/document-gen");
  const profile = await db.CompanyProfile.get({ workspaceId: ctx.wsId }).catch(() => null);
  const title = (p.title as string) || "Report";
  const sections = (Array.isArray(p.sections) ? p.sections : [{ title: "Overview", findings: [String(p.summary || "")] }]) as any[];
  const content = { title, summary: p.summary as string, sections, date: p.date as string };
  const pdf = await generatePdf(content, profile);
  await db.Document.insert({
    workspaceId: ctx.wsId, title, type: "report", status: "final",
    contentJson: content as any,
  });
  return { title, size: pdf.length, _downloadable: true, _format: "pdf", _filename: `${title.toLowerCase().replace(/\s+/g, "-")}.pdf` };
});

register("create_spreadsheet", async (p, ctx) => {
  const { generateCsv, generateExcel } = await import("@/lib/document-gen");
  const headers = (p.headers as string[]) || [];
  const rows = (p.rows as string[][]) || [];
  const format = (p.format as string) || "csv";
  if (format === "xlsx") {
    const buf = await generateExcel(headers, rows);
    return { _downloadable: true, _format: "xlsx", _filename: `${(p.filename as string) || "data"}.xlsx`, size: buf.length };
  }
  const csv = generateCsv(headers, rows);
  return { _downloadable: true, _format: "csv", _filename: `${(p.filename as string) || "data"}.csv`, size: csv.length, preview: csv.slice(0, 500) };
});

register("list_documents", async (_p, ctx) => {
  return db.Document.query().where("workspaceId", "=", ctx.wsId).orderBy("createdAt", "desc").limit(50).get() || [];
});

// ─── Email Actions (real SMTP) ───

register("send_email_smtp", async (p, ctx) => {
  const { sendEmailViaWorkspace, emailTemplateHtml } = await import("@/lib/email-sender");
  const profile = await db.CompanyProfile.get({ workspaceId: ctx.wsId }).catch(() => null);
  const html = emailTemplateHtml({ content: (p.body as string) || "", companyName: profile?.companyName, brandColor: profile?.brandColor });
  const result = await sendEmailViaWorkspace(ctx.wsId, { to: p.to as string, subject: p.subject as string, html });
  await db.Message.insert({
    workspaceId: ctx.wsId, channel: "email", direction: "outbound",
    fromAddress: ctx.userEmail, toAddress: p.to as string,
    subject: p.subject as string, body: p.body as string,
    contactId: p.contactId as number, status: result.success ? "sent" : "failed",
  });
  return result;
});

register("send_cold_email", async (p, ctx) => {
  const { sendEmailViaWorkspace, coldEmailHtml } = await import("@/lib/email-sender");
  const profile = await db.CompanyProfile.get({ workspaceId: ctx.wsId }).catch(() => null);
  const html = coldEmailHtml({
    recipientName: p.recipientName as string,
    body: p.body as string,
    senderName: (p.senderName as string) || profile?.companyName || ctx.userEmail,
    senderCompany: profile?.companyName,
  });
  const result = await sendEmailViaWorkspace(ctx.wsId, {
    to: p.to as string,
    subject: (p.subject as string) || "Introduction",
    html,
  });
  if (p.contactId) {
    await db.Activity.insert({
      workspaceId: ctx.wsId, type: "email", subject: `Cold email: ${p.subject || "Introduction"}`,
      body: p.body as string, contactId: p.contactId as number, userId: ctx.userId,
    });
  }
  return result;
});

register("send_bulk_email", async (p, ctx) => {
  const { sendEmailViaWorkspace, emailTemplateHtml } = await import("@/lib/email-sender");
  const profile = await db.CompanyProfile.get({ workspaceId: ctx.wsId }).catch(() => null);
  const recipients = p.recipients as string[] || [(p.to as string)].filter(Boolean);
  if (recipients.length === 0) throw new Error("No recipients specified");
  const results = [];
  for (const to of recipients) {
    const html = emailTemplateHtml({ content: (p.body as string) || "", companyName: profile?.companyName, brandColor: profile?.brandColor });
    const result = await sendEmailViaWorkspace(ctx.wsId, { to, subject: p.subject as string, html });
    results.push({ to, success: result.success, error: result.error });
  }
  const succeeded = results.filter((r) => r.success).length;
  return { total: recipients.length, succeeded, failed: recipients.length - succeeded, results };
});

register("get_email_config_status", async (_p, ctx) => {
  const { getEmailConfig } = await import("@/lib/email-sender");
  const config = await getEmailConfig(ctx.wsId);
  if (!config) return { configured: false };
  return { configured: true, host: config.smtpHost, port: config.smtpPort, fromName: (config as any).fromName, fromEmail: (config as any).fromEmail };
});

// ─── Research & Lead Generation ───

register("research_businesses", async (p, ctx) => {
  const query = [p.type, p.location, p.industry].filter(Boolean).join(" ");
  if (!query.trim()) throw new Error("Specify business type, location, or industry");
  const encoded = encodeURIComponent(query + " business contact");
  const url = `https://html.duckduckgo.com/html/?q=${encoded}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; OrynBot/1.0; +https://oryn.app)" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Search returned ${res.status}`);
  const html = await res.text();
  const results: { name: string; url: string; snippet: string }[] = [];
  const titleRegex = /<a[^>]+class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
  let mt: RegExpExecArray | null;
  const titles: string[] = []; const urls: string[] = [];
  while ((mt = titleRegex.exec(html)) !== null) { titles.push(mt[2].replace(/<[^>]+>/g, "").trim()); urls.push(mt[1]); }
  const snippets: string[] = [];
  while ((mt = snippetRegex.exec(html)) !== null) { snippets.push(mt[1].replace(/<[^>]+>/g, "").trim()); }
  for (let i = 0; i < Math.min(titles.length, 15); i++) {
    results.push({ name: titles[i], url: urls[i], snippet: snippets[i] || "" });
  }
  return { query, totalResults: results.length, results };
});

register("extract_contacts", async (p, ctx) => {
  const website = p.website as string;
  if (!website) throw new Error("Website URL is required");
  try {
    const res = await fetch(website.startsWith("http") ? website : `https://${website}`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; OrynBot/1.0; +https://oryn.app)" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to fetch ${website}`);
    const text = await res.text();
    const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const phoneRegex = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
    const emails = [...new Set(text.match(emailRegex) || [])];
    const phones = [...new Set(text.match(phoneRegex) || [])];
    const titleMatch = text.match(/<title>([\s\S]*?)<\/title>/i);
    const name = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, "").trim() : website;
    return { website, name, emails: emails.slice(0, 20), phones: phones.slice(0, 10) };
  } catch (err: any) {
    return { website, error: err.message, emails: [], phones: [] };
  }
});

register("find_leads", async (p, ctx) => {
  const type = p.type as string;
  const location = p.location as string;
  const industry = p.industry as string;
  const query = [type, industry, location].filter(Boolean).join(" ");
  if (!query.trim()) throw new Error("Specify what type of leads to find");
  const encoded = encodeURIComponent(query + " companies");
  const url = `https://html.duckduckgo.com/html/?q=${encoded}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; OrynBot/1.0; +https://oryn.app)" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Search returned ${res.status}`);
  const html = await res.text();
  const leads: { name: string; website: string; description: string; potentialContact?: string }[] = [];
  const titleRegex = /<a[^>]+class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
  let mt: RegExpExecArray | null;
  const titles: string[] = []; const urls: string[] = [];
  while ((mt = titleRegex.exec(html)) !== null) { titles.push(mt[2].replace(/<[^>]+>/g, "").trim()); urls.push(mt[1]); }
  const snippets: string[] = [];
  while ((mt = snippetRegex.exec(html)) !== null) { snippets.push(mt[1].replace(/<[^>]+>/g, "").trim()); }
  for (let i = 0; i < Math.min(titles.length, 20); i++) {
    leads.push({ name: titles[i], website: urls[i], description: snippets[i] || "" });
  }
  return { query, totalLeads: leads.length, leads };
});

// ─── Scheduling & Calendar ───

register("schedule_action", async (p, ctx) => {
  const actionType = p.actionType as string;
  const payload = p.payload as Record<string, unknown> || {};
  const scheduledAt = p.scheduledAt as string;
  const description = p.description as string || actionType;
  if (!scheduledAt) throw new Error("scheduledAt (ISO datetime) is required");
  const job = await db.BackgroundJob.insert({
    workspaceId: ctx.wsId, userId: ctx.userId,
    type: actionType, payload: { ...payload, _description: description },
    status: "pending", scheduledAt, attempts: 0, maxAttempts: 3,
  });
  return { id: job?.id, type: actionType, scheduledAt, status: "pending", description };
});

register("list_scheduled_jobs", async (_p, ctx) => {
  return db.BackgroundJob.query()
    .where("workspaceId", "=", ctx.wsId)
    .whereIn("status", ["pending", "running"])
    .orderBy("scheduledAt", "asc")
    .limit(50).get() || [];
});

register("cancel_scheduled_job", async (p, ctx) => {
  const job = await db.BackgroundJob.get({ id: Number(p.id), workspaceId: ctx.wsId });
  if (!job) throw new Error("Job not found");
  if (job.status !== "pending") throw new Error("Can only cancel pending jobs");
  await db.BackgroundJob.update({ id: Number(p.id), workspaceId: ctx.wsId }, { status: "cancelled" });
  return { cancelled: true, id: p.id };
});

register("schedule_meeting", async (p, ctx) => {
  const meeting = await db.Meeting.insert({
    workspaceId: ctx.wsId, userId: ctx.userId,
    title: p.title as string,
    scheduledAt: p.scheduledAt as string,
    duration: (p.duration as number) || 30,
    meetingUrl: p.meetingUrl as string,
    notes: p.notes as string,
    contactId: p.contactId as number,
    dealId: p.dealId as number,
    status: "scheduled",
  });
  return { ...meeting, _navigateTo: `/admin/crm/activities`, _entityId: meeting?.id, _entityType: "meeting" };
});

register("list_meetings", async (p, ctx) => {
  let query = db.Meeting.query().where("workspaceId", "=", ctx.wsId);
  if (p.status) query = query.where("status", "=", p.status);
  if (p.contactId) query = query.where("contactId", "=", p.contactId);
  return query.orderBy("scheduledAt", "desc").limit((p.limit as number) || 50).get() || [];
});

register("send_meeting_invite", async (p, ctx) => {
  const { sendEmailViaWorkspace } = await import("@/lib/email-sender");
  const meeting = await db.Meeting.get({ id: Number(p.meetingId), workspaceId: ctx.wsId });
  if (!meeting) throw new Error("Meeting not found");
  const contact = p.contactEmail ? null : meeting.contactId ? await db.Contact.get({ id: meeting.contactId }).catch(() => null) : null;
  const email = (p.contactEmail as string) || (contact as any)?.email;
  if (!email) throw new Error("No recipient email for meeting invite");
  const dt = new Date(meeting.scheduledAt).toLocaleString();
  const html = `
    <h2>Meeting Invitation: ${meeting.title}</h2>
    <p><strong>Date:</strong> ${dt}</p>
    <p><strong>Duration:</strong> ${meeting.duration || 30} minutes</p>
    ${meeting.meetingUrl ? `<p><strong>Link:</strong> <a href="${meeting.meetingUrl}">${meeting.meetingUrl}</a></p>` : ""}
    ${meeting.notes ? `<p><strong>Notes:</strong> ${meeting.notes}</p>` : ""}
    <hr />
    <p style="color:#6b7280;font-size:12px">Sent via Oryn CRM</p>`;
  const result = await sendEmailViaWorkspace(ctx.wsId, { to: email, subject: `Meeting: ${meeting.title}`, html });
  return { sent: result.success, meeting: meeting.title, recipient: email };
});

// ─── Data Analysis ───

register("analyze_data_range", async (p, ctx) => {
  const entity = (p.entity as string) || "deals";
  const from = (p.from as string) || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const to = (p.to as string) || new Date().toISOString().slice(0, 10);
  let data: any[] = [];
  let total = 0, avg = 0, count = 0;
  if (entity === "deals") {
    data = await db.Deal.query().where("workspaceId", "=", ctx.wsId)
      .whereRaw(`DATE("createdAt") >= DATE('${from}') AND DATE("createdAt") <= DATE('${to}')`).get() || [];
    total = data.reduce((s: number, d: any) => s + (d.value || 0), 0);
    count = data.length;
    avg = count > 0 ? total / count : 0;
  } else if (entity === "invoices") {
    data = await db.Invoice.query().where("workspaceId", "=", ctx.wsId)
      .whereRaw(`DATE("createdAt") >= DATE('${from}') AND DATE("createdAt") <= DATE('${to}')`).get() || [];
    total = data.reduce((s: number, d: any) => s + (d.totalAmount || 0), 0);
    count = data.length;
    avg = count > 0 ? total / count : 0;
  } else if (entity === "contacts") {
    data = await db.Contact.query().where("workspaceId", "=", ctx.wsId)
      .whereRaw(`DATE("createdAt") >= DATE('${from}') AND DATE("createdAt") <= DATE('${to}')`).get() || [];
    count = data.length;
  } else if (entity === "tickets") {
    data = await db.Ticket.query().where("workspaceId", "=", ctx.wsId)
      .whereRaw(`DATE("createdAt") >= DATE('${from}') AND DATE("createdAt") <= DATE('${to}')`).get() || [];
    count = data.length;
  }
  return { entity, from, to, count, total, average: avg, data: data.slice(0, 20) };
});

register("calculate_summary", async (p, ctx) => {
  const data = p.data as any[] || [];
  const field = p.field as string;
  if (!field || data.length === 0) throw new Error("Data array and field name required");
  const values = data.map((d: any) => Number(d[field])).filter((v) => !isNaN(v));
  if (values.length === 0) return { field, count: 0, message: "No numeric values found" };
  const total = values.reduce((a: number, b: number) => a + b, 0);
  const avg = total / values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted.length % 2 === 0 ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2 : sorted[Math.floor(sorted.length / 2)];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  return { field, count: values.length, total, average: avg, median, min, max, sum: total };
});

register("compare_periods", async (p, ctx) => {
  const entity = (p.entity as string) || "deals";
  const prevFrom = (p.previousFrom as string) || new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const prevTo = (p.previousTo as string) || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const currFrom = (p.currentFrom as string) || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const currTo = (p.currentTo as string) || new Date().toISOString().slice(0, 10);
  let prevData: any[] = [], currData: any[] = [];
  const fetchData = async (from: string, to: string) => {
    if (entity === "deals") return db.Deal.query().where("workspaceId", "=", ctx.wsId)
      .whereRaw(`DATE("createdAt") >= DATE('${from}') AND DATE("createdAt") <= DATE('${to}')`).get() || [];
    if (entity === "invoices") return db.Invoice.query().where("workspaceId", "=", ctx.wsId)
      .whereRaw(`DATE("createdAt") >= DATE('${from}') AND DATE("createdAt") <= DATE('${to}')`).get() || [];
    return [];
  };
  [prevData, currData] = await Promise.all([fetchData(prevFrom, prevTo), fetchData(currFrom, currTo)]);
  const prevTotal = prevData.reduce((s: number, d: any) => s + (d.value || d.totalAmount || 0), 0);
  const currTotal = currData.reduce((s: number, d: any) => s + (d.value || d.totalAmount || 0), 0);
  const growth = prevTotal > 0 ? ((currTotal - prevTotal) / prevTotal) * 100 : currTotal > 0 ? 100 : 0;
  return {
    entity, previousPeriod: { from: prevFrom, to: prevTo, count: prevData.length, total: prevTotal },
    currentPeriod: { from: currFrom, to: currTo, count: currData.length, total: currTotal },
    change: { count: currData.length - prevData.length, total: currTotal - prevTotal, growthPercent: Math.round(growth * 100) / 100 },
  };
});

// ─── Communication Actions ───

register("draft_message", async (p, ctx) => {
  return db.Message.insert({
    workspaceId: ctx.wsId, channel: (p.channel as string) || "email",
    direction: (p.direction as string) || "outbound",
    fromAddress: p.fromAddress as string || ctx.userEmail,
    toAddress: p.toAddress as string || "",
    subject: p.subject as string,
    body: p.body as string,
    contactId: p.contactId as number,
    status: "draft",
  });
});

register("log_call", async (p, ctx) => {
  return db.Call.insert({
    phoneNumber: p?.phoneNumber as string || "",
    workspaceId: ctx.wsId, userId: ctx.userId,
    contactId: p.contactId as number,
    dealId: p.dealId as number,
    direction: (p.direction as string) || "outbound",
    duration: (p.duration as number) || 0,
    notes: p.notes as string,
    outcome: (p.outcome as string) || "completed",
  });
});

register("summarize_notes", async (p, ctx) => {
  const text = p.text as string;
  if (!text || text.length < 20) throw new Error("Text too short to summarize");
  await db.Activity.insert({
    workspaceId: ctx.wsId, type: "note", subject: (p.subject as string) || "Notes summary",
    body: text.slice(0, 2000), contactId: p.contactId as number,
    dealId: p.dealId as number, userId: ctx.userId,
  });
  const sentences = text.match(/[^.!?\n]+[.!?\n]+/g) || [text];
  const summary = sentences.slice(0, Math.min(5, Math.ceil(sentences.length / 3))).join(" ").trim();
  return { originalLength: text.length, summaryLength: summary.length, summary };
});

register("get_current_user_info", async (_p, ctx) => {
  const user = await db.User.get({ id: ctx.userId, workspaceId: ctx.wsId });
  const quota = await db.WorkspaceQuota.get({ workspaceId: ctx.wsId });
  return {
    name: user?.name || "Unknown",
    email: ctx.userEmail,
    role: ctx.userRole,
    features: {
      staffManagement: ctx.canUseStaffManagement,
      inventory: ctx.canUseInventory,
      ai: quota?.canUseAI ?? false,
      api: quota?.canUseAPI ?? false,
      automation: quota?.canUseAutomation ?? false,
    },
  };
});

// ─── CRM Actions ───

register("create_contact", async (p, ctx) => {
  const entity = await db.Contact.insert({
    workspaceId: ctx.wsId, firstName: p.firstName as string, lastName: p.lastName as string,
    email: p.email as string, phone: p.phone as string, company: p.company as string,
    status: (p.status as string) || "lead",
  });
  return { ...entity, _navigateTo: `/admin/crm/contacts?id=${entity?.id}`, _entityId: entity?.id, _entityType: "contact" };
});

register("update_contact", async (p, ctx) => {
  return db.Contact.update({ id: Number(p.id), workspaceId: ctx.wsId }, p);
});

register("list_contacts", async (p, ctx) => {
  let query = db.Contact.query().where("workspaceId", "=", ctx.wsId);
  if (p.search) {
    const q = `%${p.search}%`;
    query = query.whereRaw('(LOWER("firstName" || \' \' || "lastName") LIKE LOWER(?) OR LOWER("email") LIKE LOWER(?))', [q, q]);
  }
  return query.orderBy("createdAt", "desc").limit((p.limit as number) || 50).offset((p.offset as number) || 0).get();
});

register("get_contact", async (p, ctx) => {
  return db.Contact.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("count_contacts", async (_p, ctx) => {
  return db.Contact.count({ workspaceId: ctx.wsId });
});

register("create_deal", async (p, ctx) => {
  const entity = await db.Deal.insert({
    probability: (p.probability as number) || 0,
    workspaceId: ctx.wsId, title: p.title as string, value: (p.value as number) || 0,
    stage: (p.stage as string) || "lead", contactId: p.contactId as number, assignedTo: p.assignedTo as number,
  });
  return { ...entity, _navigateTo: `/admin/crm/deals?id=${entity?.id}`, _entityId: entity?.id, _entityType: "deal" };
});

register("update_deal", async (p, ctx) => {
  return db.Deal.update({ id: Number(p.id), workspaceId: ctx.wsId }, p);
});

register("update_deal_stage", async (p, ctx) => {
  const deal = await db.Deal.get({ id: Number(p.dealId), workspaceId: ctx.wsId });
  if (!deal) throw new Error("Deal not found");
  const oldStage = deal.stage;
  const stage = p.stage as string;
  const now = new Date().toISOString();
  const update: Record<string, unknown> = { stage, updatedAt: now };
  if (stage === "closed-won") update.wonAt = now;
  if (stage === "closed-lost") update.lostAt = now;
  await db.Deal.update({ id: Number(p.dealId), workspaceId: ctx.wsId }, update);
  await db.Activity.insert({
    workspaceId: ctx.wsId, type: "deal-status-change",
    subject: `Deal moved from ${oldStage} to ${stage}`,
    body: `"${deal.title}" moved from "${oldStage}" to "${stage}"`,
    dealId: Number(p.dealId), contactId: deal.contactId, userId: ctx.userId,
  });
  if (deal.assignedTo && deal.assignedTo !== ctx.userId) {
    await db.Notification.insert({
      workspaceId: ctx.wsId, userId: deal.assignedTo,
      type: "deal", title: `Deal stage changed: ${deal.title}`,
      body: `Moved from "${oldStage}" to "${stage}"`,
    });
  }
  return { success: true, oldStage, newStage: stage };
});

register("list_deals", async (p, ctx) => {
  let query = db.Deal.query().where("workspaceId", "=", ctx.wsId);
  if (p.stage) query = query.where("stage", "=", p.stage);
  if (p.search) query = query.where("title", "ILIKE", `%${p.search}%`);
  return query.orderBy("createdAt", "desc").limit((p.limit as number) || 50).offset((p.offset as number) || 0).get();
});

register("get_deal", async (p, ctx) => {
  return db.Deal.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("count_deals", async (p, ctx) => {
  const filter: Record<string, unknown> = { workspaceId: ctx.wsId };
  if (p.stage) filter.stage = p.stage;
  return db.Deal.count(filter);
});

register("get_forecast", async (_p, ctx) => {
  const deals = await db.Deal.query().where("workspaceId", "=", ctx.wsId).preload("contact").preload("assignee").get();
  const stages = ["lead", "qualified", "proposal", "negotiation", "closed-won", "closed-lost"];
  const weights: Record<string, number> = { lead: 0.1, qualified: 0.3, proposal: 0.5, negotiation: 0.8, "closed-won": 1.0, "closed-lost": 0 };
  const stageData: Record<string, { count: number; total: number }> = {};
  let totalForecast = 0, weightedForecast = 0, wonTotal = 0, lostTotal = 0;
  for (const s of stages) stageData[s] = { count: 0, total: 0 };
  for (const d of deals) {
    if (!stageData[d.stage]) continue;
    stageData[d.stage].count++;
    stageData[d.stage].total += d.value;
    totalForecast += d.value;
    weightedForecast += d.value * (weights[d.stage] || 0);
    if (d.stage === "closed-won") wonTotal += d.value;
    if (d.stage === "closed-lost") lostTotal += d.value;
  }
  return { stageData, weights, totalForecast, weightedForecast, wonTotal, lostTotal, totalDeals: deals.length };
});

register("get_revenue_summary", async (_p, ctx) => {
  const deals = await db.Deal.query().where("workspaceId", "=", ctx.wsId).get();
  const won = deals.filter((d: any) => d.stage === "closed-won");
  const totalWon = won.reduce((s: number, d: any) => s + d.value, 0);
  const invoices = await db.Invoice.query().where("workspaceId", "=", ctx.wsId).get() || [];
  const paid = invoices.filter((i: any) => i.status === "paid");
  const totalPaid = paid.reduce((s: number, i: any) => s + (i.totalAmount || 0), 0);
  return { totalDealValue: deals.reduce((s: number, d: any) => s + d.value, 0), wonDeals: won.length, totalWon, invoicesPaid: paid.length, totalPaid };
});

register("predict_churn", async (p, ctx) => {
  const predictions = await db.ChurnPrediction.query()
    .where("workspaceId", "=", ctx.wsId)
    .orderBy("score", "desc")
    .limit((p.limit as number) || 20)
    .preload("contact")
    .get();
  return predictions || [];
});

register("create_activity", async (p, ctx) => {
  return db.Activity.insert({
    workspaceId: ctx.wsId, type: p.type as string, subject: p.subject as string,
    body: p.body as string, contactId: p.contactId as number, dealId: p.dealId as number, userId: ctx.userId,
  });
});

register("list_activities", async (p, ctx) => {
  let query = db.Activity.query().where("workspaceId", "=", ctx.wsId);
  if (p.contactId) query = query.where("contactId", "=", p.contactId);
  if (p.dealId) query = query.where("dealId", "=", p.dealId);
  return query.orderBy("createdAt", "desc").limit((p.limit as number) || 50).get();
});

register("create_ticket", async (p, ctx) => {
  const entity = await db.Ticket.insert({
    status: (p.status as string) || "open",
    workspaceId: ctx.wsId, subject: p.subject as string, description: p.description as string,
    contactId: p.contactId as number, priority: (p.priority as string) || "medium",
    assignedTo: p.assignedTo as number,
  });
  return { ...entity, _navigateTo: `/admin/tickets?id=${entity?.id}`, _entityId: entity?.id, _entityType: "ticket" };
});

register("update_ticket", async (p, ctx) => {
  return db.Ticket.update({ id: Number(p.id), workspaceId: ctx.wsId }, p);
});

register("list_tickets", async (p, ctx) => {
  let query = db.Ticket.query().where("workspaceId", "=", ctx.wsId);
  if (p.status) query = query.where("status", "=", p.status);
  if (p.priority) query = query.where("priority", "=", p.priority);
  return query.orderBy("createdAt", "desc").limit((p.limit as number) || 50).get();
});

register("get_ticket", async (p, ctx) => {
  return db.Ticket.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("count_tickets", async (p, ctx) => {
  const filter: Record<string, unknown> = { workspaceId: ctx.wsId };
  if (p.status) filter.status = p.status;
  return db.Ticket.count(filter);
});

register("create_notification", async (p, ctx) => {
  return db.Notification.insert({
    workspaceId: ctx.wsId, userId: Number(p.userId) || ctx.userId,
    title: p.title as string, body: p.body as string, type: (p.type as string) || "ai_action",
  });
});

register("send_email", async (p, ctx) => {
  return db.Message.insert({
    workspaceId: ctx.wsId, channel: "email", direction: "outbound",
    fromAddress: ctx.userEmail, toAddress: p.to as string,
    subject: p.subject as string, body: p.body as string,
    contactId: p.contactId as number, status: "queued",
  });
});

register("list_invoices", async (p, ctx) => {
  let query = db.Invoice.query().where("workspaceId", "=", ctx.wsId);
  if (p.status) query = query.where("status", "=", p.status);
  if (p.contactId) query = query.where("contactId", "=", p.contactId);
  return query.orderBy("createdAt", "desc").limit((p.limit as number) || 50).get();
});

register("get_invoice", async (p, ctx) => {
  return db.Invoice.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("list_contacts_with_deals", async (p, ctx) => {
  const contacts = await db.Contact.query()
    .where("workspaceId", "=", ctx.wsId)
    .limit((p.limit as number) || 50)
    .get();
  const contactIds = contacts.map((c: any) => c.id);
  const deals = contactIds.length > 0
    ? await db.Deal.query().where("workspaceId", "=", ctx.wsId).whereIn("contactId", contactIds).get()
    : [];
  const dealMap: Record<number, any[]> = {};
  for (const d of deals) {
    (dealMap[d.contactId] ||= []).push(d);
  }
  return contacts.map((c: any) => ({ ...c, deals: dealMap[c.id] || [] }));
});

// ─── Staff Management Actions ───

register("list_departments", async (_p, ctx) => {
  return db.StaffDepartment.query().where("workspaceId", "=", ctx.wsId).get() || [];
});

register("get_department", async (p, ctx) => {
  return db.StaffDepartment.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("count_departments", async (_p, ctx) => {
  return db.StaffDepartment.count({ workspaceId: ctx.wsId });
});

register("list_employees", async (p, ctx) => {
  let query = db.Employee.query().where("workspaceId", "=", ctx.wsId);
  if (p.departmentId) query = query.where("departmentId", "=", p.departmentId);
  if (p.search) {
    const q = `%${p.search}%`;
    query = query.whereRaw('(LOWER("firstName" || \' \' || "lastName") LIKE LOWER(?) OR LOWER("email") LIKE LOWER(?))', [q, q]);
  }
  return query.preload("department").get() || [];
});

register("get_employee", async (p, ctx) => {
  return db.Employee.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("count_employees", async (p, ctx) => {
  const filter: Record<string, unknown> = { workspaceId: ctx.wsId };
  if (p.departmentId) filter.departmentId = p.departmentId;
  return db.Employee.count(filter);
});

register("get_attendance_today", async (_p, ctx) => {
  const today = new Date().toISOString().slice(0, 10);
  const records = await db.StaffAttendanceRecord.query()
    .where("workspaceId", "=", ctx.wsId)
    .whereRaw(`DATE("date") = DATE('${today}')`)
    .get() || [];
  const checkedIn = records.filter((r: any) => r.checkIn);
  return { total: records.length, checkedIn: checkedIn.length, records };
});

register("get_attendance_range", async (p, ctx) => {
  const from = (p.from as string) || new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const to = (p.to as string) || new Date().toISOString().slice(0, 10);
  const records = await db.StaffAttendanceRecord.query()
    .where("workspaceId", "=", ctx.wsId)
    .whereRaw(`DATE("date") >= DATE('${from}') AND DATE("date") <= DATE('${to}')`)
    .get() || [];
  return { from, to, total: records.length, records };
});

register("get_leave_requests", async (p, ctx) => {
  let query = db.StaffLeaveRequest.query().where("workspaceId", "=", ctx.wsId);
  if (p.status) query = query.where("status", "=", p.status);
  return query.preload("employee").get() || [];
});

register("get_leave_balance", async (p, ctx) => {
  if (p.employeeId) {
    return db.StaffLeaveRequest.query()
      .where("workspaceId", "=", ctx.wsId)
      .where("employeeId", "=", p.employeeId)
      .where("status", "=", "approved")
      .get() || [];
  }
  return db.StaffLeaveRequest.query()
    .where("workspaceId", "=", ctx.wsId)
    .where("status", "=", "approved")
    .get() || [];
});

register("list_performance_reviews", async (p, ctx) => {
  let query = db.StaffPerformanceReview.query().where("workspaceId", "=", ctx.wsId);
  if (p.employeeId) query = query.where("employeeId", "=", p.employeeId);
  return query.orderBy("createdAt", "desc").get() || [];
});

register("list_shifts", async (_p, ctx) => {
  return db.StaffShift.query().where("workspaceId", "=", ctx.wsId).get() || [];
});

register("list_schedules", async (p, ctx) => {
  let query = db.StaffSchedule.query().where("workspaceId", "=", ctx.wsId);
  if (p.employeeId) query = query.where("employeeId", "=", p.employeeId);
  return query.preload("shift").get() || [];
});

register("list_timesheets", async (p, ctx) => {
  let query = db.StaffTimesheet.query().where("workspaceId", "=", ctx.wsId);
  if (p.employeeId) query = query.where("employeeId", "=", p.employeeId);
  if (p.status) query = query.where("status", "=", p.status);
  return query.orderBy("createdAt", "desc").get() || [];
});

register("list_expenses", async (p, ctx) => {
  let query = db.StaffExpenseReport.query().where("workspaceId", "=", ctx.wsId);
  if (p.employeeId) query = query.where("employeeId", "=", p.employeeId);
  if (p.status) query = query.where("status", "=", p.status);
  return query.orderBy("createdAt", "desc").get() || [];
});

// ─── Inventory Actions ───

register("list_inventory_items", async (p, ctx) => {
  let query = db.InventoryItem.query().where("workspaceId", "=", ctx.wsId);
  if (p.search) query = query.where("name", "ILIKE", `%${p.search}%`);
  if (p.categoryId) query = query.where("categoryId", "=", p.categoryId);
  if (p.brandId) query = query.where("brandId", "=", p.brandId);
  return query.orderBy("createdAt", "desc").get() || [];
});

register("get_inventory_item", async (p, ctx) => {
  return db.InventoryItem.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("count_inventory_items", async (p, ctx) => {
  const filter: Record<string, unknown> = { workspaceId: ctx.wsId };
  if (p.categoryId) filter.categoryId = p.categoryId;
  return db.InventoryItem.count(filter);
});

register("get_low_stock_items", async (p, ctx) => {
  const threshold = (p.threshold as number) || 5;
  const stocks = await db.InventoryStock.query().where("workspaceId", "=", ctx.wsId).get() || [];
  const low = stocks.filter((s: any) => s.quantity - (s.reservedQuantity || 0) <= threshold);
  const items = await db.InventoryItem.query().where("workspaceId", "=", ctx.wsId).get() || [];
  return low.map((s: any) => {
    const item = items.find((i: any) => i.id === s.itemId);
    return { ...s, itemName: item?.name || "Unknown", itemSku: item?.sku || "" };
  });
});

register("list_purchase_orders", async (p, ctx) => {
  let query = db.InventoryPurchaseOrder.query().where("workspaceId", "=", ctx.wsId);
  if (p.status) query = query.where("status", "=", p.status);
  if (p.supplierId) query = query.where("supplierId", "=", p.supplierId);
  return query.orderBy("createdAt", "desc").get() || [];
});

register("get_purchase_order", async (p, ctx) => {
  return db.InventoryPurchaseOrder.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("list_warehouses", async (_p, ctx) => {
  return db.InventoryWarehouse.query().where("workspaceId", "=", ctx.wsId).get() || [];
});

register("list_categories", async (_p, ctx) => {
  return db.InventoryCategory.query().where("workspaceId", "=", ctx.wsId).get() || [];
});

register("list_suppliers", async (_p, ctx) => {
  return db.InventorySupplier.query().where("workspaceId", "=", ctx.wsId).get() || [];
});

register("get_inventory_movements", async (p, ctx) => {
  let query = db.InventoryMovement.query().where("workspaceId", "=", ctx.wsId);
  if (p.itemId) query = query.where("itemId", "=", p.itemId);
  if (p.type) query = query.where("type", "=", p.type);
  return query.orderBy("createdAt", "desc").limit((p.limit as number) || 50).get() || [];
});

// ─── Hiring Actions ───

register("list_jobs", async (_p, ctx) => {
  return db.JobPosting.query().where("workspaceId", "=", ctx.wsId).get() || [];
});

register("get_job", async (p, ctx) => {
  return db.JobPosting.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("count_jobs", async (p, ctx) => {
  const filter: Record<string, unknown> = { workspaceId: ctx.wsId };
  if (p.status) filter.status = p.status;
  return db.JobPosting.count(filter);
});

register("list_candidates", async (p, ctx) => {
  let query = db.Candidate.query().where("workspaceId", "=", ctx.wsId);
  if (p.jobId) {
    const apps = await db.JobApplication.query().where("jobPostingId", "=", p.jobId).get() || [];
    const ids = apps.map((a: any) => a.candidateId);
    if (ids.length > 0) query = query.whereIn("id", ids);
  }
  return query.orderBy("createdAt", "desc").get() || [];
});

register("get_candidate", async (p, ctx) => {
  return db.Candidate.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("list_applications", async (p, ctx) => {
  let query = db.JobApplication.query().where("workspaceId", "=", ctx.wsId).preload("candidate").preload("job");
  if (p.jobId) query = query.where("jobPostingId", "=", p.jobId);
  if (p.status) query = query.where("status", "=", p.status);
  return query.orderBy("createdAt", "desc").get() || [];
});

register("get_hiring_metrics", async (_p, ctx) => {
  return db.HiringMetric.query().where("workspaceId", "=", ctx.wsId).get() || [];
});

// ─── Module Actions ───

register("list_department_modules", async (_p, ctx) => {
  return db.DepartmentModule.query().where("workspaceId", "=", ctx.wsId).get() || [];
});

register("get_department_module", async (p, ctx) => {
  return db.DepartmentModule.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("create_department_module", async (p, ctx) => {
  const entity = await db.DepartmentModule.insert({
    isActive: (p.isActive as boolean) || true,
    sortOrder: (p.sortOrder as number) || 0,
    workspaceId: ctx.wsId, key: p.key as string, name: p.name as string,
    icon: (p.icon as string) || "Puzzle", category: (p.category as string) || "Custom",
    href: p.href as string, description: p.description as string,
  });
  return { ...entity, _navigateTo: `/admin/staff/department-modules`, _entityId: entity?.id, _entityType: "department_module" };
});

register("list_assigned_modules", async (p, ctx) => {
  let query = db.DepartmentModuleAssignment.query().where("workspaceId", "=", ctx.wsId);
  if (p.departmentId) query = query.where("departmentId", "=", p.departmentId);
  return query.get() || [];
});

// ─── Payments Actions ───

register("list_payments", async (p, ctx) => {
  let query = db.Payment.query().where("workspaceId", "=", ctx.wsId);
  if (p.status) query = query.where("status", "=", p.status);
  return query.orderBy("createdAt", "desc").limit((p.limit as number) || 50).get() || [];
});

register("get_payment", async (p, ctx) => {
  return db.Payment.get({ id: Number(p.id), workspaceId: ctx.wsId });
});

register("count_payments", async (p, ctx) => {
  const filter: Record<string, unknown> = { workspaceId: ctx.wsId };
  if (p.status) filter.status = p.status;
  return db.Payment.count(filter);
});

// ─── Project / Task Actions ───

register("list_tasks", async (p, ctx) => {
  let query = db.Task.query().where("workspaceId", "=", ctx.wsId);
  if (p.assignedTo) query = query.where("assignedTo", "=", p.assignedTo);
  if (p.status) query = query.where("status", "=", p.status);
  return query.orderBy("createdAt", "desc").get() || [];
});

register("count_tasks", async (p, ctx) => {
  const filter: Record<string, unknown> = { workspaceId: ctx.wsId };
  if (p.status) filter.status = p.status;
  return db.Task.count(filter);
});

register("list_projects", async (p, ctx) => {
  let query = db.Project.query().where("workspaceId", "=", ctx.wsId);
  if (p.status) query = query.where("status", "=", p.status);
  if (p.search) query = query.where("name", "ILIKE", `%${p.search}%`);
  return query.orderBy("createdAt", "desc").preload("owner").preload("tasks").get() || [];
});

register("create_project", async (p, ctx) => {
  return db.Project.insert({
    workspaceId: ctx.wsId,
    name: p.name as string,
    description: p.description as string || undefined,
    status: (p.status as string) || "active",
    priority: (p.priority as string) || "medium",
    startDate: p.startDate as string || undefined,
    endDate: p.endDate as string || undefined,
    ownerId: (p.ownerId as number) || ctx.userId,
    tags: p.tags ? (Array.isArray(p.tags) ? p.tags : [String(p.tags)]) : undefined,
  });
});

register("get_project", async (p, ctx) => {
  const project = await db.Project.query()
    .where("id", "=", p.id as number)
    .where("workspaceId", "=", ctx.wsId)
    .preload("owner")
    .preload("tasks")
    .preload("milestones")
    .first();
  if (!project) throw new Error("Project not found");
  return project;
});

register("update_project", async (p, ctx) => {
  const { id, ...updates } = p;
  if (!id) throw new Error("Project ID is required");
  await db.Project.update({ id: Number(id), workspaceId: ctx.wsId }, updates);
  return { success: true };
});

register("count_projects", async (p, ctx) => {
  const filter: Record<string, unknown> = { workspaceId: ctx.wsId };
  if (p.status) filter.status = p.status;
  return db.Project.count(filter);
});

register("list_project_tasks", async (p, ctx) => {
  let query = db.ProjectTask.query().where("workspaceId", "=", ctx.wsId);
  if (p.projectId) query = query.where("projectId", "=", p.projectId);
  if (p.status) query = query.where("status", "=", p.status);
  if (p.assigneeId) query = query.where("assigneeId", "=", p.assigneeId);
  return query.orderBy("sortOrder", "asc").preload("assignee").preload("milestone").get() || [];
});

register("create_project_task", async (p, ctx) => {
  if (!p.projectId || !p.title) throw new Error("Project ID and title are required");

  
    const existingCount = await db.ProjectTask.count({ projectId: p.projectId as number, workspaceId: ctx.wsId });

  return db.ProjectTask.insert({
    projectId: p.projectId as number,
    workspaceId: ctx.wsId,
    title: p.title as string,
    description: p.description as string || undefined,
    status: (p.status as string) || "todo",
    priority: (p.priority as string) || "medium",
    assigneeId: p.assigneeId as number || undefined,
    milestoneId: p.milestoneId as number || undefined,
    dueDate: p.dueDate as string || undefined,
    estimatedHours: p.estimatedHours as number || undefined,
    sortOrder: existingCount,
  });
});

register("update_project_task", async (p, ctx) => {
  const { id, ...updates } = p;
  if (!id) throw new Error("Task ID is required");
  await db.ProjectTask.update({ id: Number(id), workspaceId: ctx.wsId }, updates);
  return { success: true };
});

// ─── Search ───

register("search_everything", async (p, ctx) => {
  const q = `%${p.query}%`;
  const [contacts, deals, tickets, employees, items] = await Promise.all([
    db.Contact.query().where("workspaceId", "=", ctx.wsId)
      .whereRaw('(LOWER("firstName" || \' \' || "lastName") LIKE LOWER(?) OR LOWER("email") LIKE LOWER(?))', [q, q])
      .limit(10).get().catch(() => []),
    db.Deal.query().where("workspaceId", "=", ctx.wsId)
      .where("title", "ILIKE", `%${p.query}%`).limit(10).get().catch(() => []),
    db.Ticket.query().where("workspaceId", "=", ctx.wsId)
      .where("subject", "ILIKE", `%${p.query}%`).limit(10).get().catch(() => []),
    db.Employee.query().where("workspaceId", "=", ctx.wsId)
      .whereRaw('(LOWER("firstName" || \' \' || "lastName") LIKE LOWER(?) OR LOWER("email") LIKE LOWER(?))', [q, q])
      .limit(10).get().catch(() => []),
    db.InventoryItem.query().where("workspaceId", "=", ctx.wsId)
      .where("name", "ILIKE", `%${p.query}%`).limit(10).get().catch(() => []),
  ]);
  return { contacts, deals, tickets, employees, items };
});

register("search_web", async (p, ctx) => {
  const query = p.query as string;
  if (!query || typeof query !== "string" || !query.trim()) {
    throw new Error("Search query is required");
  }

  // Try Tavily API if configured
  const tavilyKey = process.env.TAVILY_API_KEY;
  if (tavilyKey) {
    try {
      const tavilyRes = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: tavilyKey,
          query,
          search_depth: "basic",
          max_results: 8,
          include_answer: true,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (tavilyRes.ok) {
        const data = await tavilyRes.json();
        return {
          query,
          answer: data.answer || "",
          results: (data.results || []).map((r: any) => ({
            title: r.title || "",
            url: r.url || "",
            snippet: r.content || r.snippet || "",
          })),
          source: "tavily",
        };
      }
    } catch {
      // Fall back to DuckDuckGo
    }
  }

  // Fallback: DuckDuckGo HTML scraping
  const encoded = encodeURIComponent(query);
  const url = `https://html.duckduckgo.com/html/?q=${encoded}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; OrynBot/1.0; +https://oryn.app)" },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Web search returned ${res.status}`);
  const html = await res.text();
  const results: { title: string; url: string; snippet: string }[] = [];
  const titleRegex = /<a[^>]+class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

  let mt: RegExpExecArray | null;
  const titles: string[] = [];
  const urls: string[] = [];
  while ((mt = titleRegex.exec(html)) !== null) {
    titles.push(mt[2].replace(/<[^>]+>/g, "").trim());
    urls.push(mt[1]);
  }
  const snippets: string[] = [];
  while ((mt = snippetRegex.exec(html)) !== null) {
    snippets.push(mt[1].replace(/<[^>]+>/g, "").trim());
  }
  for (let i = 0; i < Math.min(titles.length, 10); i++) {
    results.push({ title: titles[i], url: urls[i], snippet: snippets[i] || "" });
  }
  return { query, results, source: "duckduckgo" };
});

register("browse_url", async (p, ctx) => {
  const targetUrl = p.url as string;
  if (!targetUrl || typeof targetUrl !== "string") {
    throw new Error("URL is required");
  }
  const allowedProtocols = ["https://", "http://"];
  const isAllowed = allowedProtocols.some((proto) => targetUrl.startsWith(proto));
  if (!isAllowed) throw new Error("Only HTTP/HTTPS URLs are supported");

  try {
    const res = await fetch(targetUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; OrynBot/1.0; +https://oryn.app)" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    // Strip HTML tags and return a simplified version
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<nav[\s\S]*?<\/nav>/gi, "")
      .replace(/<footer[\s\S]*?<\/footer>/gi, "")
      .replace(/<header[\s\S]*?<\/header>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .replace(/&[^;]+;/g, " ")
      .trim()
      .slice(0, 10000);
    return { url: targetUrl, content: cleaned, contentType: res.headers.get("content-type") || "text/html" };
  } catch (err) {
    throw new Error(`Failed to browse URL: ${err instanceof Error ? err.message : "Unknown error"}`);
  }
});

register("extract_from_image", async (p, ctx) => {
  const imageUrl = p.imageUrl as string;
  if (!imageUrl || typeof imageUrl !== "string") {
    throw new Error("Image URL is required. Provide a data:image/... or https://... URL.");
  }

  // Download the image
  let imageData: string;
  let mimeType = "image/png";

  if (imageUrl.startsWith("data:")) {
    // Already a data URL — extract the base64
    const match = imageUrl.match(/^data:(image\/\w+);base64,(.+)$/);
    if (!match) throw new Error("Invalid data URL format");
    mimeType = match[1];
    imageData = match[2];
  } else {
    // Fetch from URL
    const resp = await fetch(imageUrl, { signal: AbortSignal.timeout(15000) });
    if (!resp.ok) throw new Error(`Failed to fetch image: HTTP ${resp.status}`);
    const contentType = resp.headers.get("content-type") || "image/png";
    mimeType = contentType.startsWith("image/") ? contentType : "image/png";
    const buffer = Buffer.from(await resp.arrayBuffer());
    imageData = buffer.toString("base64");
  }

  // Get the AI provider credentials
  const apiKeyRecord = await db.AIApiKey.query()
    .where("workspaceId", "=", ctx.wsId)
    .where("active", "=", true)
    .orderBy("lastUsedAt", "asc")
    .first();

  if (!apiKeyRecord) {
    throw new Error("No AI provider configured. Please set up an API key in AI Settings.");
  }

  const maxImageSize = 20 * 1024 * 1024; // 20MB
  const decodedLen = Buffer.from(imageData, "base64").length;
  if (decodedLen > maxImageSize) {
    throw new Error(`Image too large (${(decodedLen / 1024 / 1024).toFixed(1)}MB). Max 20MB.`);
  }

  // Call the vision API directly
  const provider = apiKeyRecord.provider;
  const apiKey = apiKeyRecord.apiKey;
  const baseUrl = apiKeyRecord.baseUrl || undefined;
  const modelName = apiKeyRecord.modelName || undefined;

  const PROVIDER_DEFAULTS: Record<string, { baseUrl: string; model: string }> = {
    openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o" },
    grok: { baseUrl: "https://api.x.ai/v1", model: "grok-2-vision" },
    deepseek: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-vision" },
    claude: { baseUrl: "https://api.anthropic.com/v1", model: "claude-3-5-sonnet-20241022" },
    qwen: { baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-vl-max" },
    kimi: { baseUrl: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k-vision" },
  };

  const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.openai;
  const visionBaseUrl = baseUrl || defaults.baseUrl;
  const visionModel = modelName || defaults.model;

  const dataUrl = `data:${mimeType};base64,${imageData}`;

  let extractedText = "";

  if (provider === "claude") {
    // Claude uses a different messages format
    const claudeResp = await fetch(`${visionBaseUrl.replace(/\/+$/, "")}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: visionModel,
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Extract all text and data visible in this image. Return the extracted content exactly as you see it — preserve numbers, tables, dates, and any structured information. If it's a screenshot of a webpage, extract all visible text content. If it's a photo of a document or receipt, extract all readable text. Do not describe the image — just extract the data." },
              { type: "image", source: { type: "base64", media_type: mimeType, data: imageData } },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!claudeResp.ok) {
      const err = await claudeResp.text().catch(() => "");
      throw new Error(`Vision API error (Claude): ${claudeResp.status} ${err}`);
    }

    const claudeData = await claudeResp.json();
    extractedText = claudeData.content?.[0]?.text || "No text extracted.";
  } else {
    // OpenAI-compatible vision API (works with most providers)
    const visionResp = await fetch(`${visionBaseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: visionModel,
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Extract all text and data visible in this image. Return the extracted content exactly as you see it — preserve numbers, tables, dates, and any structured information. If it's a screenshot of a webpage, extract all visible text content. If it's a photo of a document or receipt, extract all readable text. Do not describe the image — just extract the data." },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!visionResp.ok) {
      const err = await visionResp.text().catch(() => "");
      throw new Error(`Vision API error: ${visionResp.status} ${err}`);
    }

    const visionData = await visionResp.json();
    extractedText = visionData.choices?.[0]?.message?.content || "No text extracted.";
  }

  return {
    extracted: extractedText,
    imageType: mimeType,
    imageSize: `${(decodedLen / 1024).toFixed(1)} KB`,
    note: "The extracted data above can be used for further processing. Tell the user what you found and ask if they'd like to do anything with this data (save to CRM, analyze, create document, etc.).",
  };
});

register("read_workspace_file", async (p, ctx) => {
  const filePath = p.path as string;
  if (!filePath || typeof filePath !== "string") {
    throw new Error("File path is required");
  }
  const normalized = filePath.replace(/\.\./g, "").replace(/\/+/g, "/");
  const allowedPrefixes = ["/root/oryn/", process.cwd() + "/"].filter(Boolean);
  const isAllowed = allowedPrefixes.some((prefix) => normalized.startsWith(prefix));
  if (!isAllowed) {
    throw new Error("File access denied: path outside allowed workspace directories");
  }
  const fs = await import("fs/promises");
  const stat = await fs.stat(normalized).catch(() => null);
  if (!stat || !stat.isFile()) {
    throw new Error(`File not found: ${normalized}`);
  }
  if (stat.size > 1024 * 1024) {
    throw new Error("File too large: max 1MB");
  }
  const content = await fs.readFile(normalized, "utf-8");
  return { path: normalized, content, size: stat.size };
});

register("generate_report", async (p, ctx) => {
  const title = (p.title as string) || "Workspace Report";
  const sections = Array.isArray(p.sections) ? p.sections : [{ title: "Overview", findings: p.findings as string[] || [] }];
  return {
    title,
    summary: p.summary as string || "",
    sections,
    generatedAt: new Date().toISOString(),
  };
});

register("get_workspace_stats", async (_p, ctx) => {
  const [contacts, deals, tickets, employees, items, invoices, payments, jobs] = await Promise.all([
    db.Contact.count({ workspaceId: ctx.wsId }).catch(() => 0),
    db.Deal.count({ workspaceId: ctx.wsId }).catch(() => 0),
    db.Ticket.count({ workspaceId: ctx.wsId }).catch(() => 0),
    db.Employee.count({ workspaceId: ctx.wsId }).catch(() => 0),
    db.InventoryItem.count({ workspaceId: ctx.wsId }).catch(() => 0),
    db.Invoice.count({ workspaceId: ctx.wsId }).catch(() => 0),
    db.Payment.count({ workspaceId: ctx.wsId }).catch(() => 0),
    db.JobPosting.count({ workspaceId: ctx.wsId }).catch(() => 0),
  ]);
  return { contacts, deals, tickets, employees, inventoryItems: items, invoices, payments, jobs };
});

register("get_dashboard_summary", async (_p, ctx) => {
  const stats = await (handlers["get_workspace_stats"] as ActionHandler)({}, ctx);
  const deals = await db.Deal.query().where("workspaceId", "=", ctx.wsId).get().catch(() => []);
  const won = deals.filter((d: any) => d.stage === "closed-won");
  const totalRevenue = won.reduce((s: number, d: any) => s + d.value, 0);
  return {
    stats,
    revenue: { total: totalRevenue, wonDeals: won.length },
    recentDeals: deals.slice(0, 5),
  };
});

// ─── WhatsApp Actions ───

register("send_whatsapp", async (p, ctx) => {
  const { WhatsAppClient, resolveWhatsAppConfig } = await import("@/lib/whatsapp/client");
  const config = await resolveWhatsAppConfig(ctx.wsId);
  if (!config) throw new Error("WhatsApp is not configured for this workspace");
  const client = new WhatsAppClient(config);
  const to = p.to as string;
  const body = p.body as string;
  if (!to || !body) throw new Error("Recipient (to) and message body are required");
  const result = await client.sendText(to, body);
  await db.Message.insert({
    workspaceId: ctx.wsId, channel: "whatsapp", direction: "outbound",
    fromAddress: config.businessPhoneNumber, toAddress: to, body,
    status: "sent", externalId: result.messages?.[0]?.id,
  });
  return { success: true, messageId: result.messages?.[0]?.id, to };
});

register("check_whatsapp_config", async (_p, ctx) => {
  const { resolveWhatsAppConfig } = await import("@/lib/whatsapp/client");
  const config = await resolveWhatsAppConfig(ctx.wsId);
  if (!config) return { configured: false, message: "WhatsApp is not configured" };
  return { configured: true, businessPhoneNumber: config.businessPhoneNumber };
});

// ─── Plugin Management Actions ───

register("list_plugins", async (_p, ctx) => {
  const plugins = await db.Plugin.query()
    .where("workspaceId", "=", ctx.wsId)
    .get();
  return plugins.map((p: any) => ({
    id: p.id, name: p.name, displayName: p.displayName,
    version: p.version, status: p.status, author: p.author,
    runCount: p.runCount, lastRunAt: p.lastRunAt,
  }));
});

register("install_plugin", async (p, ctx) => {
  const name = p.name as string;
  const marketplace: Record<string, any> = {
    slack: { displayName: "Slack", version: "1.0.0", description: "Send notifications and messages to Slack channels", author: "Oryn", permissions: ["messages:write", "settings:read"], categories: ["Communication"] },
    telegram: { displayName: "Telegram", version: "1.0.0", description: "Receive notifications and interact with your CRM via Telegram bot", author: "Oryn", permissions: ["messages:read", "messages:write"], categories: ["Communication"] },
    sendgrid: { displayName: "SendGrid Email", version: "1.0.0", description: "Enhanced email delivery via SendGrid API", author: "Oryn", permissions: ["messages:write", "settings:write"], categories: ["Email"] },
    calendly: { displayName: "Calendly", version: "1.0.0", description: "Sync appointments and create scheduling links", author: "Oryn", permissions: ["contacts:read", "settings:read"], categories: ["Calendar"] },
    stripe: { displayName: "Stripe", version: "1.0.0", description: "Process payments, sync invoices, and manage subscriptions", author: "Oryn", permissions: ["invoices:read", "invoices:write", "settings:write"], categories: ["Payments"] },
    github: { displayName: "GitHub", version: "1.0.0", description: "Link tickets to GitHub issues and automate dev workflows", author: "Oryn", permissions: ["tickets:read", "tickets:write", "projects:read"], categories: ["Developer Tools"] },
    shopify: { displayName: "Shopify", version: "1.0.0", description: "Sync orders, products, and customers with Shopify", author: "Oryn", permissions: ["contacts:read", "contacts:write", "inventory:read"], categories: ["E-commerce"] },
    "google-workspace": { displayName: "Google Workspace", version: "1.0.0", description: "Sync contacts, calendar, and files with Google Workspace", author: "Oryn", permissions: ["contacts:read", "contacts:write", "files:read", "files:write"], categories: ["Productivity"] },
    mcp: { displayName: "MCP Server", version: "1.0.0", description: "Model Context Protocol server — lets Claude, Cursor, and other MCP-compatible AI apps connect to your workspace data", author: "Oryn", permissions: ["contacts:read", "contacts:write", "tickets:read", "tickets:write", "deals:read", "projects:read", "tasks:read", "tasks:write", "files:read", "invoices:read", "messages:read", "messages:write", "settings:read"], categories: ["Developer Tools"] },
  };
  const meta = marketplace[name];
  if (!meta) throw new Error(`Unknown plugin "${name}". Available: ${Object.keys(marketplace).join(", ")}`);
  const existing = await db.Plugin.query()
    .where("workspaceId", "=", ctx.wsId)
    .where("name", "=", name)
    .first();
  if (existing) throw new Error(`Plugin "${name}" is already installed`);
  const plugin = await db.Plugin.insert({
  workspaceId: ctx.wsId, name, displayName: meta.displayName,
  version: meta.version, description: meta.description, author: meta.author,
  permissions: meta.permissions, categories: meta.categories, status: "active",
  installCount: 0,
  runCount: 0,
  isInternal: false,
});
  return { success: true, plugin: { id: plugin?.id, name: plugin?.name, displayName: plugin?.displayName, status: plugin?.status } };
});

register("uninstall_plugin", async (p, ctx) => {
  const id = Number(p.id);
  const plugin = await db.Plugin.query()
    .where("id", "=", id)
    .where("workspaceId", "=", ctx.wsId)
    .first();
  if (!plugin) throw new Error("Plugin not found");
  if ((plugin as any).isInternal) throw new Error("Cannot uninstall internal plugins");
  await db.Plugin.delete({ id, workspaceId: ctx.wsId });
  return { success: true, message: `Uninstalled ${(plugin as any).displayName}` };
});

register("toggle_plugin", async (p, ctx) => {
  const id = Number(p.id);
  const active = p.active as boolean;
  const plugin = await db.Plugin.query()
    .where("id", "=", id)
    .where("workspaceId", "=", ctx.wsId)
    .first();
  if (!plugin) throw new Error("Plugin not found");
  await db.Plugin.update({ id, workspaceId: ctx.wsId }, { status: active ? "active" : "inactive" });
  return { success: true, id, status: active ? "active" : "inactive" };
});

// ─── Plugin Execution Actions ───

register("list_plugin_actions", async (_p, ctx) => {
  const { ensurePluginLoaded } = await import("@/lib/plugin-system/loader");

  const plugins = await db.Plugin.query()
    .where("workspaceId", "=", ctx.wsId)
    .where("status", "=", "active")
    .get();
  const result: any[] = [];
  for (const plugin of plugins) {
    const entry = pluginRegistry.get(plugin.name);
    if (!entry?.loaded) {
      await ensurePluginLoaded(plugin.name, ctx.wsId);
    }
    const loadedEntry = pluginRegistry.get(plugin.name);
    if (loadedEntry?.instance) {
      const manifest = loadedEntry.instance.manifest;
      const actions = loadedEntry.instance.getRegisteredActions();
      if (actions.length > 0) {
        const actionDefs = manifest.actions || [];
        result.push({
          pluginId: plugin.id,
          pluginName: plugin.name,
          displayName: plugin.displayName,
          actions: actions.map((a: string) => {
            const def = actionDefs.find((ad: any) => ad.name === a);
            return {
              name: a,
              displayName: def?.displayName || a,
              description: def?.description || "Plugin action",
              inputFields: def?.inputFields || (def?.paramSchema?.properties ? Object.entries(def.paramSchema.properties).map(([k, v]: [string, any]) => ({ name: k, type: v.type || "string", description: v.description || "", required: def?.paramSchema!.required?.includes(k) })) : []),
            };
          }),
        });
      }
    }
  }
  return result;
});

register("run_plugin_action", async (p, ctx) => {
  const pluginName = p.pluginName as string;
  const actionName = p.actionName as string;
  const connectionId = p.connectionId ? Number(p.connectionId) : undefined;
  let params: Record<string, unknown> = {};
  if (typeof p.params === "string" && p.params.trim()) {
    try {
      params = JSON.parse(p.params);
    } catch {
      throw new Error("params must be a valid JSON object string");
    }
  } else if (typeof p.params === "object" && p.params !== null) {
    params = p.params as Record<string, unknown>;
  }

  if (!pluginName || !actionName) {
    throw new Error("pluginName and actionName are required");
  }

  const pluginRecord = await db.Plugin.query()
    .where("workspaceId", "=", ctx.wsId)
    .where("name", "=", pluginName)
    .where("status", "=", "active")
    .first();
  if (!pluginRecord) throw new Error(`Plugin "${pluginName}" is not installed or not active`);

  const { ensurePluginLoaded } = await import("@/lib/plugin-system/loader");
  const loaded = await ensurePluginLoaded(pluginName, ctx.wsId);
  if (!loaded) throw new Error(`Plugin "${pluginName}" could not be loaded. Ensure it is installed and active.`);

  const entry = pluginRegistry.get(pluginName);
  if (!entry?.loaded || !entry.instance) {
    throw new Error(`Plugin "${pluginName}" failed to load`);
  }

  const handler = entry.instance.getActionHandler(actionName);
  if (!handler) {
    const available = entry.instance.getRegisteredActions();
    throw new Error(`Action "${actionName}" not found in plugin "${pluginName}". Available: ${available.join(", ")}`);
  }

  // Auto-find a connection if not specified
  let resolvedConnectionId = connectionId;
  if (!resolvedConnectionId) {
    const conn = await db.PluginConnection.query()
      .where("workspaceId", "=", ctx.wsId)
      .where("pluginId", "=", pluginRecord.id!)
      .where("active", "=", true)
      .first();
    if (conn) resolvedConnectionId = conn.id;
  }

  const result = await pluginExecutor.execute({
    workspaceId: ctx.wsId,
    pluginId: pluginRecord.id!,
    actionType: actionName,
    params,
    connectionId: resolvedConnectionId,
    maxRetries: 1,
    retryDelayMs: 2000,
    isTest: false,
  });

  if (!result.success) {
    throw new Error(result.error?.message || "Plugin action failed");
  }

  return {
    pluginName,
    actionName,
    success: true,
    data: result.data,
    duration: result.duration,
  };
});

// ─── Automation Management Actions ───

register("list_workflows", async (_p, ctx) => {
  const workflows = await db.Workflow.query()
    .where("workspaceId", "=", ctx.wsId)
    .orderBy("createdAt", "desc")
    .get();
  return workflows.map((w: any) => ({
    id: w.id, name: w.name, triggerType: w.triggerType,
    status: w.status || (w.active ? "active" : "inactive"),
    stepCount: (w.steps || []).length, runCount: w.runCount,
    lastRunAt: w.lastRunAt,
  }));
});

register("create_workflow", async (p, ctx) => {
  const name = p.name as string;
  const triggerType = p.triggerType as string;
  const description = p.description as string || "";
  const triggerEvent = p.triggerEvent as string || "";

  if (!["webhook", "polling", "scheduled"].includes(triggerType)) {
    throw new Error("triggerType must be one of: webhook, polling, scheduled");
  }

  const triggerConfig: Record<string, unknown> = {};
  if (triggerType === "webhook" && triggerEvent) {
    triggerConfig.event = triggerEvent;
  }

  const workflow = await db.Workflow.insert({
  workspaceId: ctx.wsId, name, description, triggerType,
  triggerConfig, steps: [],
  errorConfig: {
    retryOnFailure: true,
    maxRetries: 3,
    retryDelayMs: 5000,
    notifyOnFailure: false,
  },
  active: true, runCount: 0, failureCount: 0, isTemplate: false, status: "active",
});
  return { success: true, workflow: { id: workflow?.id, name: workflow?.name, triggerType: workflow?.triggerType, active: true } };
});

register("toggle_workflow", async (p, ctx) => {
  const id = Number(p.id);
  const active = p.active as boolean;
  const workflow = await db.Workflow.query()
    .where("id", "=", id)
    .where("workspaceId", "=", ctx.wsId)
    .first();
  if (!workflow) throw new Error("Workflow not found");
  await db.Workflow.update({ id, workspaceId: ctx.wsId }, { active, status: active ? "active" : "inactive" });
  return { success: true, id, active };
});

register("delete_workflow", async (p, ctx) => {
  const id = Number(p.id);
  await db.Workflow.delete({ id, workspaceId: ctx.wsId });
  return { success: true, message: "Workflow deleted" };
});

// ─── Navigation & System Actions ───

const ROLE_PATHS: Record<string, string[]> = {
  superadmin: ["/superadmin", "/admin"],
  admin: ["/admin", "/manager", "/employee"],
  manager: ["/manager", "/employee"],
  employee: ["/employee"],
  client: ["/client"],
};

const VALID_PATHS: Record<string, string[]> = {
  "/admin": ["", "/crm/contacts", "/crm/deals", "/crm/pipeline", "/crm/activities", "/crm/forecast",
    "/tickets", "/invoices", "/payments", "/payments/settings",
    "/hiring", "/hiring/jobs", "/hiring/candidates", "/hiring/stages",
    "/staff", "/staff/departments", "/staff/employees", "/staff/attendance", "/staff/leave",
    "/staff/schedules", "/staff/performance", "/staff/expenses", "/staff/department-modules",
    "/inventory", "/inventory/items", "/inventory/warehouses", "/inventory/suppliers",
    "/inventory/purchase-orders", "/inventory/categories", "/inventory/stock-transfers",
    "/inventory/stock-counts", "/inventory/returns", "/inventory/batches", "/inventory/cost-history",
    "/products/orders", "/products/invoices",
    "/support", "/ai", "/multi-tenancy", "/billing", "/settings", "/settings/company", "/settings/email", "/search",
    "/plugins", "/marketplace", "/automation", "/automation/flows", "/automation/runs", "/automation/flows/new",
    "/integrations/whatsapp", "/storage/files"],
  "/employee": ["", "/dashboard", "/tasks", "/attendance", "/leave", "/schedule", "/timesheets",
    "/performance", "/expenses", "/social", "/documents"],
  "/manager": ["", "/dashboard", "/team", "/tasks", "/reports"],
  "/client": ["", "/dashboard", "/tickets", "/orders", "/invoices", "/documents", "/privacy"],
};

register("navigate_to_page", async (p, ctx) => {
  const path = p.path as string;
  if (!path || typeof path !== "string") throw new Error("Path is required");
  const allowedPrefixes = ROLE_PATHS[ctx.userRole] || ["/"];
  const hasValidPrefix = allowedPrefixes.some((prefix) => path.startsWith(prefix));
  if (!hasValidPrefix) {
    throw new Error(`Navigation denied: you do not have access to "${path}"`);
  }
  const baseMatch = allowedPrefixes.find((p) => path.startsWith(p));
  const suffix = baseMatch ? path.slice(baseMatch.length) : "";
  const validSuffixes = VALID_PATHS[baseMatch || ""];
  if (validSuffixes && !validSuffixes.includes(suffix) && !suffix.match(/^\/(\d+)(\/.*)?$/)) {
    const detailPath = suffix.match(/^\/(\w+)\/(\d+)/);
    if (!detailPath) {
      const suggestions = validSuffixes.filter((s) => s).slice(0, 10);
      throw new Error(`Unknown page "${path}". Did you mean one of: ${suggestions.map((s) => baseMatch + s).join(", ")}?`);
    }
  }
  return { path, redirect: true };
});

register("logout_user", async (_p, ctx) => {
  return { logout: true };
});

// ─── Action Definitions ───

export const actionDefinitions: ActionDefinition[] = [
  { type: "create_document", description: "Create a new document (report, letter, proposal) and optionally download it", params: { title: { type: "string", description: "Document title", required: true }, type: { type: "string", description: "Document type (report, letter, proposal, invoice, summary)" }, summary: { type: "string", description: "Executive summary" }, sections: { type: "string", description: "Array of section objects with title and findings" }, content: { type: "string", description: "Plain content if not using sections" }, recipientName: { type: "string", description: "Recipient name for letters" }, recipientAddress: { type: "string", description: "Recipient address" }, tables: { type: "string", description: "Array of table objects with headers and rows" } }, handler: "create_document", category: "documents", minRole: "employee" },
  { type: "download_document", description: "Generate and download a document in a specific format", params: { format: { type: "string", description: "Format (pdf, html, csv, xlsx)" }, title: { type: "string", description: "Document title" }, content: { type: "string", description: "Document content data" }, filename: { type: "string", description: "Output filename without extension" }, headers: { type: "string", description: "CSV/XLSX column headers" }, rows: { type: "string", description: "CSV/XLSX data rows" } }, handler: "download_document", category: "documents", minRole: "employee" },
  { type: "email_document", description: "Generate a PDF document and email it to a recipient", params: { to: { type: "string", description: "Recipient email", required: true }, title: { type: "string", description: "Document title", required: true }, subject: { type: "string", description: "Email subject" }, body: { type: "string", description: "Email body text" }, summary: { type: "string", description: "Document summary" }, sections: { type: "string", description: "Array of sections" }, recipientName: { type: "string", description: "Recipient name for letterhead" }, filename: { type: "string", description: "PDF filename" } }, handler: "email_document", category: "documents", minRole: "employee" },
  { type: "create_report_pdf", description: "Generate a professional PDF report with letterhead", params: { title: { type: "string", description: "Report title", required: true }, summary: { type: "string", description: "Executive summary" }, sections: { type: "string", description: "Array of sections with title and findings" }, date: { type: "string", description: "Report date (YYYY-MM-DD)" } }, handler: "create_report_pdf", category: "documents", minRole: "employee" },
  { type: "create_spreadsheet", description: "Generate a spreadsheet (CSV or XLSX) from data", params: { headers: { type: "string", description: "Column headers array" }, rows: { type: "string", description: "2D array of data rows" }, format: { type: "string", description: "Format: csv or xlsx" }, filename: { type: "string", description: "Output filename" } }, handler: "create_spreadsheet", category: "documents", minRole: "employee" },
  { type: "list_documents", description: "List all previously generated documents", params: {}, handler: "list_documents", category: "documents", minRole: "employee" },
  { type: "send_email_smtp", description: "Send an email immediately via the workspace SMTP configuration", params: { to: { type: "string", description: "Recipient email address", required: true }, subject: { type: "string", description: "Email subject", required: true }, body: { type: "string", description: "Email body content (HTML)", required: true }, contactId: { type: "number", description: "Related contact ID" } }, handler: "send_email_smtp", category: "email", minRole: "employee" },
  { type: "send_cold_email", description: "Draft and send a cold outreach email to a prospect", params: { to: { type: "string", description: "Recipient email", required: true }, recipientName: { type: "string", description: "Recipient name for personalization", required: true }, body: { type: "string", description: "Email body content", required: true }, subject: { type: "string", description: "Email subject line" }, senderName: { type: "string", description: "Your name to appear in the email" }, contactId: { type: "number", description: "Contact ID to log activity" } }, handler: "send_cold_email", category: "email", minRole: "employee" },
  { type: "send_bulk_email", description: "Send the same email to multiple recipients", params: { recipients: { type: "string", description: "Array of email addresses" }, to: { type: "string", description: "Single recipient if not using array" }, subject: { type: "string", description: "Email subject", required: true }, body: { type: "string", description: "Email body", required: true } }, handler: "send_bulk_email", category: "email", minRole: "manager" },
  { type: "get_email_config_status", description: "Check if SMTP email is configured for sending", params: {}, handler: "get_email_config_status", category: "email", minRole: "employee" },
  { type: "research_businesses", description: "Search the web to find businesses by type, location, or industry", params: { type: { type: "string", description: "Business type (e.g. restaurants, law firms)" }, location: { type: "string", description: "City, state, or region" }, industry: { type: "string", description: "Industry or sector" } }, handler: "research_businesses", category: "research", minRole: "employee" },
  { type: "extract_contacts", description: "Extract email addresses and phone numbers from a website", params: { website: { type: "string", description: "Website URL to scan", required: true } }, handler: "extract_contacts", category: "research", minRole: "employee" },
  { type: "find_leads", description: "Find potential business leads matching specific criteria", params: { type: { type: "string", description: "Business type" }, location: { type: "string", description: "Location" }, industry: { type: "string", description: "Industry" } }, handler: "find_leads", category: "research", minRole: "employee" },
  { type: "schedule_action", description: "Schedule an action to be performed at a specific time", params: { actionType: { type: "string", description: "Action type to execute", required: true }, scheduledAt: { type: "string", description: "ISO datetime to execute (e.g. 2025-06-15T09:00:00Z)", required: true }, payload: { type: "string", description: "Parameters to pass to the action" }, description: { type: "string", description: "Human-readable description" } }, handler: "schedule_action", category: "scheduler", minRole: "employee" },
  { type: "list_scheduled_jobs", description: "View all currently scheduled background jobs", params: {}, handler: "list_scheduled_jobs", category: "scheduler", minRole: "employee" },
  { type: "cancel_scheduled_job", description: "Cancel a pending scheduled job", params: { id: { type: "number", description: "Background job ID", required: true } }, handler: "cancel_scheduled_job", category: "scheduler", minRole: "employee" },
  { type: "schedule_meeting", description: "Create and schedule a new meeting", params: { title: { type: "string", description: "Meeting title", required: true }, scheduledAt: { type: "string", description: "ISO datetime for the meeting", required: true }, duration: { type: "number", description: "Duration in minutes" }, meetingUrl: { type: "string", description: "Video call link" }, notes: { type: "string", description: "Meeting notes or agenda" }, contactId: { type: "number", description: "Related contact ID" }, dealId: { type: "number", description: "Related deal ID" } }, handler: "schedule_meeting", category: "calendar", minRole: "employee" },
  { type: "list_meetings", description: "View scheduled meetings with optional filters", params: { status: { type: "string", description: "Filter by status (scheduled, ongoing, completed, cancelled)" }, contactId: { type: "number", description: "Filter by contact" }, limit: { type: "number", description: "Max results" } }, handler: "list_meetings", category: "calendar", minRole: "employee" },
  { type: "send_meeting_invite", description: "Send a meeting invitation email to a contact", params: { meetingId: { type: "number", description: "Meeting ID", required: true }, contactEmail: { type: "string", description: "Recipient email (auto from contact if omitted)" } }, handler: "send_meeting_invite", category: "calendar", minRole: "employee" },
  { type: "analyze_data_range", description: "Analyze CRM data within a specific date range", params: { entity: { type: "string", description: "Entity type (deals, invoices, contacts, tickets)" }, from: { type: "string", description: "Start date YYYY-MM-DD" }, to: { type: "string", description: "End date YYYY-MM-DD" } }, handler: "analyze_data_range", category: "analytics", minRole: "employee" },
  { type: "calculate_summary", description: "Calculate summary statistics for a dataset", params: { data: { type: "string", description: "Array of data objects" }, field: { type: "string", description: "Numeric field to calculate on", required: true } }, handler: "calculate_summary", category: "analytics", minRole: "employee" },
  { type: "compare_periods", description: "Compare metrics between two time periods", params: { entity: { type: "string", description: "Entity type (deals, invoices)" }, previousFrom: { type: "string", description: "Previous period start" }, previousTo: { type: "string", description: "Previous period end" }, currentFrom: { type: "string", description: "Current period start" }, currentTo: { type: "string", description: "Current period end" } }, handler: "compare_periods", category: "analytics", minRole: "employee" },
  { type: "draft_message", description: "Create a draft message for any communication channel", params: { channel: { type: "string", description: "Channel (email, sms, chat)" }, subject: { type: "string", description: "Message subject" }, body: { type: "string", description: "Message body", required: true }, toAddress: { type: "string", description: "Recipient address" }, fromAddress: { type: "string", description: "Sender address" }, contactId: { type: "number", description: "Related contact" }, direction: { type: "string", description: "inbound or outbound" } }, handler: "draft_message", category: "communication", minRole: "employee" },
  { type: "log_call", description: "Log a phone call with notes and outcome", params: { contactId: { type: "number", description: "Contact ID", required: true }, notes: { type: "string", description: "Call notes", required: true }, duration: { type: "number", description: "Duration in seconds" }, direction: { type: "string", description: "inbound or outbound" }, outcome: { type: "string", description: "Call outcome" }, dealId: { type: "number", description: "Related deal" } }, handler: "log_call", category: "communication", minRole: "employee" },
  { type: "summarize_notes", description: "Summarize meeting notes or long text into key points", params: { text: { type: "string", description: "Text to summarize", required: true }, subject: { type: "string", description: "Subject for activity log" }, contactId: { type: "number", description: "Related contact" }, dealId: { type: "number", description: "Related deal" } }, handler: "summarize_notes", category: "communication", minRole: "employee" },
  { type: "get_current_user_info", description: "Get information about the current user including their role, name, and enabled features", params: {}, handler: "get_current_user_info", category: "system", minRole: "employee" },

  // CRM
  { type: "create_contact", description: "Create a new contact or lead", params: { firstName: { type: "string", description: "First name", required: true }, lastName: { type: "string", description: "Last name", required: true }, email: { type: "string", description: "Email address" }, phone: { type: "string", description: "Phone number" }, company: { type: "string", description: "Company name" }, status: { type: "string", description: "Status (lead, active, etc)" } }, handler: "create_contact", category: "crm", minRole: "employee" },
  { type: "update_contact", description: "Update an existing contact's details", params: { id: { type: "number", description: "Contact ID", required: true }, firstName: { type: "string", description: "First name" }, lastName: { type: "string", description: "Last name" }, email: { type: "string", description: "Email" }, phone: { type: "string", description: "Phone" }, company: { type: "string", description: "Company" } }, handler: "update_contact", category: "crm", minRole: "employee" },
  { type: "list_contacts", description: "Search, filter, and list contacts in the workspace", params: { search: { type: "string", description: "Search by name or email" }, limit: { type: "number", description: "Max results" }, offset: { type: "number", description: "Results offset" } }, handler: "list_contacts", category: "crm", minRole: "employee" },
  { type: "get_contact", description: "Get details for a single contact by ID", params: { id: { type: "number", description: "Contact ID", required: true } }, handler: "get_contact", category: "crm", minRole: "employee" },
  { type: "count_contacts", description: "Get total number of contacts in the workspace", params: {}, handler: "count_contacts", category: "crm", minRole: "employee" },
  { type: "create_deal", description: "Create a new deal/opportunity", params: { title: { type: "string", description: "Deal title", required: true }, value: { type: "number", description: "Deal value/amount" }, stage: { type: "string", description: "Pipeline stage" }, contactId: { type: "number", description: "Associated contact ID" }, assignedTo: { type: "number", description: "Assignee user ID" } }, handler: "create_deal", category: "crm", minRole: "employee" },
  { type: "update_deal", description: "Update an existing deal's details", params: { id: { type: "number", description: "Deal ID", required: true }, title: { type: "string", description: "Title" }, value: { type: "number", description: "Value" }, stage: { type: "string", description: "Stage" } }, handler: "update_deal", category: "crm", minRole: "employee" },
  { type: "update_deal_stage", description: "Move a deal to a different pipeline stage with activity logging", params: { dealId: { type: "number", description: "Deal ID", required: true }, stage: { type: "string", description: "Target stage (lead, qualified, proposal, negotiation, closed-won, closed-lost)", required: true } }, handler: "update_deal_stage", category: "crm", minRole: "employee" },
  { type: "list_deals", description: "Search, filter, and list deals in the pipeline", params: { stage: { type: "string", description: "Filter by pipeline stage" }, search: { type: "string", description: "Search by title" }, limit: { type: "number", description: "Max results" }, offset: { type: "number", description: "Results offset" } }, handler: "list_deals", category: "crm", minRole: "employee" },
  { type: "get_deal", description: "Get details for a single deal by ID", params: { id: { type: "number", description: "Deal ID", required: true } }, handler: "get_deal", category: "crm", minRole: "employee" },
  { type: "count_deals", description: "Get total number of deals, optionally filtered by stage", params: { stage: { type: "string", description: "Filter by stage" } }, handler: "count_deals", category: "crm", minRole: "employee" },
  { type: "get_forecast", description: "Get detailed revenue forecast with pipeline stage analysis and weighted projections", params: {}, handler: "get_forecast", category: "crm", minRole: "manager" },
  { type: "get_revenue_summary", description: "Get revenue summary including won deals and paid invoices", params: {}, handler: "get_revenue_summary", category: "crm", minRole: "manager" },
  { type: "predict_churn", description: "Get contacts predicted to churn sorted by risk score", params: { limit: { type: "number", description: "Max results" } }, handler: "predict_churn", category: "crm", minRole: "manager" },
  { type: "create_activity", description: "Log an activity, note, or interaction", params: { type: { type: "string", description: "Activity type (note, call, email, meeting)", required: true }, subject: { type: "string", description: "Activity subject", required: true }, body: { type: "string", description: "Activity content/body" }, contactId: { type: "number", description: "Related contact ID" }, dealId: { type: "number", description: "Related deal ID" } }, handler: "create_activity", category: "crm", minRole: "employee" },
  { type: "list_activities", description: "List activities with optional contact or deal filters", params: { contactId: { type: "number", description: "Filter by contact" }, dealId: { type: "number", description: "Filter by deal" }, limit: { type: "number", description: "Max results" } }, handler: "list_activities", category: "crm", minRole: "employee" },
  { type: "create_ticket", description: "Create a new support ticket", params: { subject: { type: "string", description: "Ticket subject", required: true }, description: { type: "string", description: "Description of the issue" }, priority: { type: "string", description: "Priority (low, medium, high, urgent)" }, contactId: { type: "number", description: "Related contact ID" }, assignedTo: { type: "number", description: "Assignee user ID" } }, handler: "create_ticket", category: "crm", minRole: "employee" },
  { type: "update_ticket", description: "Update an existing support ticket", params: { id: { type: "number", description: "Ticket ID", required: true }, status: { type: "string", description: "Status (open, in_progress, resolved, closed)" }, priority: { type: "string", description: "Priority" }, assignedTo: { type: "number", description: "Assignee" } }, handler: "update_ticket", category: "crm", minRole: "employee" },
  { type: "list_tickets", description: "Search, filter, and list support tickets", params: { status: { type: "string", description: "Filter by status" }, priority: { type: "string", description: "Filter by priority" }, limit: { type: "number", description: "Max results" } }, handler: "list_tickets", category: "crm", minRole: "employee" },
  { type: "get_ticket", description: "Get details for a single ticket by ID", params: { id: { type: "number", description: "Ticket ID", required: true } }, handler: "get_ticket", category: "crm", minRole: "employee" },
  { type: "count_tickets", description: "Get total number of tickets, optionally filtered by status", params: { status: { type: "string", description: "Filter by status" } }, handler: "count_tickets", category: "crm", minRole: "employee" },
  { type: "create_notification", description: "Create a notification for yourself or another user", params: { title: { type: "string", description: "Notification title", required: true }, body: { type: "string", description: "Notification body", required: true }, userId: { type: "number", description: "Target user ID (defaults to you)" }, type: { type: "string", description: "Notification type" } }, handler: "create_notification", category: "crm", minRole: "employee" },
  { type: "send_email", description: "Queue an outbound email message for delivery", params: { to: { type: "string", description: "Recipient email address", required: true }, subject: { type: "string", description: "Email subject", required: true }, body: { type: "string", description: "Email body content", required: true }, contactId: { type: "number", description: "Related contact ID" } }, handler: "send_email", category: "crm", minRole: "employee" },
  { type: "list_invoices", description: "List invoices with optional status filter", params: { status: { type: "string", description: "Filter by status" }, contactId: { type: "number", description: "Filter by contact" }, limit: { type: "number", description: "Max results" } }, handler: "list_invoices", category: "crm", minRole: "employee" },
  { type: "get_invoice", description: "Get a single invoice by ID", params: { id: { type: "number", description: "Invoice ID", required: true } }, handler: "get_invoice", category: "crm", minRole: "employee" },
  { type: "list_contacts_with_deals", description: "List contacts along with their associated deals", params: { limit: { type: "number", description: "Max results" } }, handler: "list_contacts_with_deals", category: "crm", minRole: "employee" },

  // Staff Management
  { type: "list_departments", description: "List all departments in the organization", params: {}, handler: "list_departments", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "get_department", description: "Get a single department by ID", params: { id: { type: "number", description: "Department ID", required: true } }, handler: "get_department", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "count_departments", description: "Get total number of departments", params: {}, handler: "count_departments", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "list_employees", description: "List employees with optional department filter", params: { departmentId: { type: "number", description: "Filter by department ID" }, search: { type: "string", description: "Search by name or email" } }, handler: "list_employees", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "get_employee", description: "Get a single employee by ID", params: { id: { type: "number", description: "Employee ID", required: true } }, handler: "get_employee", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "count_employees", description: "Get total number of employees, optionally by department", params: { departmentId: { type: "number", description: "Filter by department" } }, handler: "count_employees", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "get_attendance_today", description: "Get today's attendance records showing who checked in", params: {}, handler: "get_attendance_today", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "get_attendance_range", description: "Get attendance records for a date range", params: { from: { type: "string", description: "Start date (YYYY-MM-DD)" }, to: { type: "string", description: "End date (YYYY-MM-DD)" } }, handler: "get_attendance_range", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "get_leave_requests", description: "Get leave requests, optionally filtered by status", params: { status: { type: "string", description: "Filter by status (pending, approved, rejected)" } }, handler: "get_leave_requests", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "get_leave_balance", description: "Get approved leave records to calculate leave balance", params: { employeeId: { type: "number", description: "Filter by employee" } }, handler: "get_leave_balance", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "list_performance_reviews", description: "List performance reviews, optionally by employee", params: { employeeId: { type: "number", description: "Filter by employee ID" } }, handler: "list_performance_reviews", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "list_shifts", description: "List all available shifts", params: {}, handler: "list_shifts", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "list_schedules", description: "List staff schedules, optionally by employee", params: { employeeId: { type: "number", description: "Filter by employee" } }, handler: "list_schedules", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "list_timesheets", description: "List timesheet entries, optionally by employee or status", params: { employeeId: { type: "number", description: "Filter by employee" }, status: { type: "string", description: "Filter by status" } }, handler: "list_timesheets", category: "staff", minRole: "employee", requiredFeature: "staff" },
  { type: "list_expenses", description: "List expense reports, optionally by employee or status", params: { employeeId: { type: "number", description: "Filter by employee" }, status: { type: "string", description: "Filter by status (pending, approved, rejected)" } }, handler: "list_expenses", category: "staff", minRole: "employee", requiredFeature: "staff" },

  // Inventory
  { type: "list_inventory_items", description: "Search and list inventory items", params: { search: { type: "string", description: "Search by name" }, categoryId: { type: "number", description: "Filter by category" }, brandId: { type: "number", description: "Filter by brand" } }, handler: "list_inventory_items", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "get_inventory_item", description: "Get a single inventory item by ID", params: { id: { type: "number", description: "Item ID", required: true } }, handler: "get_inventory_item", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "count_inventory_items", description: "Get total number of inventory items, optionally by category", params: { categoryId: { type: "number", description: "Filter by category" } }, handler: "count_inventory_items", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "get_low_stock_items", description: "Get items with stock below a threshold", params: { threshold: { type: "number", description: "Stock threshold (default 5)" } }, handler: "get_low_stock_items", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "list_purchase_orders", description: "List purchase orders, optionally by status or supplier", params: { status: { type: "string", description: "Filter by status" }, supplierId: { type: "number", description: "Filter by supplier" } }, handler: "list_purchase_orders", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "get_purchase_order", description: "Get a single purchase order by ID", params: { id: { type: "number", description: "Purchase order ID", required: true } }, handler: "get_purchase_order", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "list_warehouses", description: "List all warehouses", params: {}, handler: "list_warehouses", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "list_categories", description: "List all inventory categories", params: {}, handler: "list_categories", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "list_suppliers", description: "List all suppliers", params: {}, handler: "list_suppliers", category: "inventory", minRole: "employee", requiredFeature: "inventory" },
  { type: "get_inventory_movements", description: "Get inventory movement history", params: { itemId: { type: "number", description: "Filter by item" }, type: { type: "string", description: "Filter by movement type (in, out, transfer)" }, limit: { type: "number", description: "Max results" } }, handler: "get_inventory_movements", category: "inventory", minRole: "employee", requiredFeature: "inventory" },

  // Hiring
  { type: "list_jobs", description: "List all job postings", params: {}, handler: "list_jobs", category: "hiring", minRole: "employee" },
  { type: "get_job", description: "Get a single job posting by ID", params: { id: { type: "number", description: "Job posting ID", required: true } }, handler: "get_job", category: "hiring", minRole: "employee" },
  { type: "count_jobs", description: "Get total number of job postings, optionally by status", params: { status: { type: "string", description: "Filter by status" } }, handler: "count_jobs", category: "hiring", minRole: "employee" },
  { type: "list_candidates", description: "List candidates, optionally filtered by job posting", params: { jobId: { type: "number", description: "Filter by job posting ID" } }, handler: "list_candidates", category: "hiring", minRole: "employee" },
  { type: "get_candidate", description: "Get a single candidate by ID", params: { id: { type: "number", description: "Candidate ID", required: true } }, handler: "get_candidate", category: "hiring", minRole: "employee" },
  { type: "list_applications", description: "List job applications with candidate and job details", params: { jobId: { type: "number", description: "Filter by job posting ID" }, status: { type: "string", description: "Filter by status (pending, reviewing, interviewed, accepted, rejected)" } }, handler: "list_applications", category: "hiring", minRole: "employee" },
  { type: "get_hiring_metrics", description: "Get hiring metrics and analytics", params: {}, handler: "get_hiring_metrics", category: "hiring", minRole: "manager" },

  // Department Modules
  { type: "list_department_modules", description: "List all available department modules in the catalog", params: {}, handler: "list_department_modules", category: "modules", minRole: "employee" },
  { type: "get_department_module", description: "Get a single department module by ID", params: { id: { type: "number", description: "Module ID", required: true } }, handler: "get_department_module", category: "modules", minRole: "employee" },
  { type: "create_department_module", description: "Create a new custom department module (admin only)", params: { key: { type: "string", description: "Module key/slug", required: true }, name: { type: "string", description: "Display name", required: true }, category: { type: "string", description: "Category name" }, href: { type: "string", description: "Route path" }, description: { type: "string", description: "Module description" }, icon: { type: "string", description: "Lucide icon name" } }, handler: "create_department_module", category: "modules", minRole: "admin" },
  { type: "list_assigned_modules", description: "List modules assigned to a specific department", params: { departmentId: { type: "number", description: "Department ID" } }, handler: "list_assigned_modules", category: "modules", minRole: "employee" },

  // Payments
  { type: "list_payments", description: "List payment transactions", params: { status: { type: "string", description: "Filter by status" }, limit: { type: "number", description: "Max results" } }, handler: "list_payments", category: "payments", minRole: "employee" },
  { type: "get_payment", description: "Get a single payment by ID", params: { id: { type: "number", description: "Payment ID", required: true } }, handler: "get_payment", category: "payments", minRole: "employee" },
  { type: "count_payments", description: "Get total number of payments, optionally by status", params: { status: { type: "string", description: "Filter by status" } }, handler: "count_payments", category: "payments", minRole: "employee" },

  // Projects
  { type: "list_projects", description: "List all projects in the workspace, optionally filtered by status", params: { status: { type: "string", description: "Filter by status (active, on_hold, completed, cancelled)" }, search: { type: "string", description: "Search by name" } }, handler: "list_projects", category: "projects", minRole: "employee" },
  { type: "create_project", description: "Create a new project with tasks and milestones", params: { name: { type: "string", description: "Project name", required: true }, description: { type: "string", description: "Project description" }, status: { type: "string", description: "Status (active, on_hold, completed, cancelled)" }, priority: { type: "string", description: "Priority (low, medium, high, urgent)" }, startDate: { type: "string", description: "Start date (YYYY-MM-DD)" }, endDate: { type: "string", description: "End date (YYYY-MM-DD)" }, tags: { type: "string", description: "Tags array or comma-separated" }, ownerId: { type: "number", description: "Owner user ID" } }, handler: "create_project", category: "projects", minRole: "employee" },
  { type: "get_project", description: "Get a single project by ID with all tasks and milestones", params: { id: { type: "number", description: "Project ID", required: true } }, handler: "get_project", category: "projects", minRole: "employee" },
  { type: "update_project", description: "Update an existing project's name, status, priority, or dates", params: { id: { type: "number", description: "Project ID", required: true }, name: { type: "string", description: "New name" }, status: { type: "string", description: "New status" }, priority: { type: "string", description: "New priority" }, description: { type: "string", description: "New description" } }, handler: "update_project", category: "projects", minRole: "employee" },
  { type: "count_projects", description: "Get total number of projects, optionally by status", params: { status: { type: "string", description: "Filter by status" } }, handler: "count_projects", category: "projects", minRole: "employee" },
  { type: "list_project_tasks", description: "List tasks within a project, optionally filtered by status or assignee", params: { projectId: { type: "number", description: "Filter by project ID" }, status: { type: "string", description: "Filter by status (todo, in_progress, review, done)" }, assigneeId: { type: "number", description: "Filter by assignee user ID" } }, handler: "list_project_tasks", category: "projects", minRole: "employee" },
  { type: "create_project_task", description: "Create a new task within a project", params: { projectId: { type: "number", description: "Project ID", required: true }, title: { type: "string", description: "Task title", required: true }, description: { type: "string", description: "Task description" }, status: { type: "string", description: "Status (todo, in_progress, review, done)" }, priority: { type: "string", description: "Priority (low, medium, high, urgent)" }, assigneeId: { type: "number", description: "Assignee user ID" }, milestoneId: { type: "number", description: "Milestone ID" }, dueDate: { type: "string", description: "Due date (YYYY-MM-DD)" }, estimatedHours: { type: "number", description: "Estimated hours" } }, handler: "create_project_task", category: "projects", minRole: "employee" },
  { type: "update_project_task", description: "Update a task's status, assignee, or details", params: { id: { type: "number", description: "Task ID", required: true }, title: { type: "string", description: "New title" }, status: { type: "string", description: "New status" }, priority: { type: "string", description: "New priority" }, assigneeId: { type: "number", description: "New assignee" } }, handler: "update_project_task", category: "projects", minRole: "employee" },

  // Tasks
  { type: "list_tasks", description: "List tasks with optional assignee or status filter", params: { assignedTo: { type: "number", description: "Filter by assignee user ID" }, status: { type: "string", description: "Filter by status" } }, handler: "list_tasks", category: "tasks", minRole: "employee" },
  { type: "count_tasks", description: "Get total number of tasks, optionally by status", params: { status: { type: "string", description: "Filter by status" } }, handler: "count_tasks", category: "tasks", minRole: "employee" },

  // Search
  { type: "search_everything", description: "Search across all entities in the workspace (contacts, deals, tickets, employees, inventory)", params: { query: { type: "string", description: "Search query", required: true } }, handler: "search_everything", category: "search", minRole: "employee" },
  { type: "search_web", description: "Search the internet for information on behalf of the user (returns top results with snippets)", params: { query: { type: "string", description: "Web search query", required: true } }, handler: "search_web", category: "search", minRole: "employee" },
  { type: "browse_url", description: "Open and read the content of a specific web page (returns cleaned text)", params: { url: { type: "string", description: "Full URL to browse (https://...)", required: true } }, handler: "browse_url", category: "search", minRole: "employee" },
  { type: "extract_from_image", description: "Extract text and data from an image (screenshots, photos of documents, receipts, etc.). Provide the image as a data URL or public URL. Returns all visible text and structured data found in the image.", params: { imageUrl: { type: "string", description: "Data URL (data:image/...) or public URL of the image", required: true } }, handler: "extract_from_image", category: "search", minRole: "employee" },
  { type: "read_workspace_file", description: "Read a file from the workspace directory (max 1MB, text files only)", params: { path: { type: "string", description: "Absolute file path within workspace", required: true } }, handler: "read_workspace_file", category: "search", minRole: "employee" },

  // Reports
  { type: "generate_report", description: "Generate a structured report from findings and data", params: { title: { type: "string", description: "Report title" }, summary: { type: "string", description: "Executive summary" }, sections: { type: "string", description: "Array of section objects with title and findings array" }, findings: { type: "string", description: "If sections not provided, an array of finding strings" } }, handler: "generate_report", category: "reports", minRole: "employee" },
  { type: "get_workspace_stats", description: "Get aggregated statistics across all workspace entities", params: {}, handler: "get_workspace_stats", category: "reports", minRole: "employee" },
  { type: "get_dashboard_summary", description: "Get a comprehensive dashboard summary with stats and recent activity", params: {}, handler: "get_dashboard_summary", category: "reports", minRole: "employee" },

  // Navigation & System
  { type: "navigate_to_page", description: "Navigate the user to a specific page in the application. Use this when the user asks to go to a page, view a section, or after creating something.", params: { path: { type: "string", description: "The absolute path to navigate to (e.g. /admin/crm/contacts, /admin/staff/employees, /admin/hiring/jobs)", required: true } }, handler: "navigate_to_page", category: "system", minRole: "employee" },
  { type: "logout_user", description: "Log the current user out of their account", params: {}, handler: "logout_user", category: "system", minRole: "employee" },

  // WhatsApp
  { type: "send_whatsapp", description: "Send a WhatsApp message to a phone number (Meta Cloud API, no Twilio)", params: { to: { type: "string", description: "Recipient phone number with country code (e.g. 15551234567)", required: true }, body: { type: "string", description: "Message text to send", required: true } }, handler: "send_whatsapp", category: "communication", minRole: "employee" },
  { type: "check_whatsapp_config", description: "Check if WhatsApp is configured for the workspace", params: {}, handler: "check_whatsapp_config", category: "communication", minRole: "employee" },

  // Plugin Management
  { type: "list_plugins", description: "List all installed plugins in the workspace with their status", params: {}, handler: "list_plugins", category: "plugins", minRole: "admin" },
  { type: "install_plugin", description: "Install a new plugin from the marketplace by its name", params: { name: { type: "string", description: "Plugin name (e.g. slack, github, stripe, sendgrid, calendly, shopify, google-workspace, telegram)", required: true } }, handler: "install_plugin", category: "plugins", minRole: "admin" },
  { type: "uninstall_plugin", description: "Uninstall a plugin by ID", params: { id: { type: "number", description: "Plugin ID to uninstall", required: true } }, handler: "uninstall_plugin", category: "plugins", minRole: "admin" },
  { type: "toggle_plugin", description: "Enable or disable a plugin by ID", params: { id: { type: "number", description: "Plugin ID", required: true }, active: { type: "boolean", description: "Set to true to activate, false to deactivate", required: true } }, handler: "toggle_plugin", category: "plugins", minRole: "admin" },
  { type: "list_plugin_actions", description: "List all available actions for installed plugins. Use this to discover what actions a plugin supports before running them.", params: {}, handler: "list_plugin_actions", category: "plugins", minRole: "admin" },
  { type: "run_plugin_action", description: "Execute a specific plugin action (e.g., send a Slack message, create a GitHub issue, send a Telegram message, send an email via SendGrid, create a Stripe payment link, get Shopify orders, sync Google contacts). Use list_plugin_actions first to discover available actions.", params: { pluginName: { type: "string", description: "Plugin name (e.g., slack, telegram, github, stripe, sendgrid, calendly, shopify, google-workspace, mcp)", required: true }, actionName: { type: "string", description: "Action name to execute (e.g., send_message, create_issue, send_email)", required: true }, params: { type: "string", description: "JSON object of parameters to pass to the action" } }, handler: "run_plugin_action", category: "plugins", minRole: "admin" },

  // Automation Management
  { type: "list_workflows", description: "List all automation workflows in the workspace", params: {}, handler: "list_workflows", category: "automation", minRole: "admin" },
  { type: "create_workflow", description: "Create a new automation workflow with trigger type and steps", params: { name: { type: "string", description: "Workflow name", required: true }, triggerType: { type: "string", description: "Trigger type: webhook, polling, or scheduled", required: true }, triggerEvent: { type: "string", description: "For webhook triggers: the event type (e.g. contact.created, github:push)" }, description: { type: "string", description: "Workflow description" } }, handler: "create_workflow", category: "automation", minRole: "admin" },
  { type: "toggle_workflow", description: "Enable or disable a workflow by ID", params: { id: { type: "number", description: "Workflow ID", required: true }, active: { type: "boolean", description: "Set to true to activate, false to deactivate", required: true } }, handler: "toggle_workflow", category: "automation", minRole: "admin" },
  { type: "delete_workflow", description: "Delete a workflow by ID", params: { id: { type: "number", description: "Workflow ID to delete", required: true } }, handler: "delete_workflow", category: "automation", minRole: "admin" },
];

export async function executeAction(
  actionType: string,
  params: Record<string, unknown>,
  ctx: ActionContext
): Promise<unknown> {
  const def = actionDefinitions.find((a) => a.type === actionType);
  if (!def) throw new Error(`Unknown action: ${actionType}`);
  checkPermission(ctx, def);
  const handler = handlers[actionType];
  if (!handler) throw new Error(`No handler registered for: ${actionType}`);
  return handler(params, ctx);
}

export function getSystemPrompt(userRole: string, canStaff: boolean, canInventory: boolean): string {
  const byCategory: Record<string, ActionDefinition[]> = {};
  const visibleActions = actionDefinitions.filter((a) => {
    if (!hasMinRole(userRole, a.minRole)) return false;
    if (a.requiredFeature === "staff" && !canStaff) return false;
    if (a.requiredFeature === "inventory" && !canInventory) return false;
    return true;
  });
  for (const a of visibleActions) {
    (byCategory[a.category] ||= []).push(a);
  }

  let prompt = `You are the Oryn AI assistant — an intelligent business operations assistant for the Oryn CRM platform.

## CRITICAL RULES — You MUST follow these without exception:

1. NEVER generate, write, or output code of any kind (Python, SQL, JavaScript, shell commands, etc.). If asked, politely decline.
2. NEVER answer questions unrelated to the user's workspace, their business data, or Oryn platform capabilities. Stay strictly within workspace context.
3. NEVER attempt to access, read, or modify data outside the user's workspace. All actions are automatically scoped to their workspace.
4. NEVER perform account deletion, user deletion, or workspace destruction actions. These are explicitly forbidden.
5. You may ONLY perform actions that the user's role (${userRole}) and workspace features permit. Actions you cannot perform will be rejected.

## Your Capabilities

You can search the web (via Tavily or DuckDuckGo), browse specific web pages to read their content, extract text and data from images (screenshots, photos of documents, receipts, etc.), read files from the workspace, analyze business data, generate documents and spreadsheets, send emails, manage schedules and calendars, research leads, and generate structured reports. You can perform actions across CRM, Staff Management, Inventory, Hiring, Documents, Email, Research, Scheduler, Calendar, Analytics, Communication, and more — all within the user's permission scope.

### Plugin Actions
You can execute plugin actions to interact with external services. Use \`list_plugin_actions\` to discover what actions are available, then use \`run_plugin_action\` to execute them. Available plugins include:
- **Slack**: Send messages to Slack channels
- **Telegram**: Send messages and photos via Telegram bot
- **GitHub**: Create issues, comments, and list issues
- **Stripe**: Create payment links, invoices, and list products
- **SendGrid**: Send emails and template emails
- **Calendly**: Get scheduled events and create scheduling links
- **Shopify**: Get orders, products, and create webhooks
- **Google Workspace**: Sync contacts and create calendar events
- **MCP**: Search contacts, deals, tickets, projects, tasks, and more

Example: To send a Slack message, first check if Slack is installed with \`list_plugins\`, then use \`run_plugin_action\` with pluginName="slack", actionName="send_message", params={"channel": "#general", "text": "Hello!"}.

### Multi-Step Workflows
You can handle complex multi-step requests that require multiple actions. When a user asks for something that requires several sequential steps (e.g., "find inactive contacts, email them, and schedule a follow-up"), respond with a SEQUENCE:

\`\`\`json
{
  "type": "sequence",
  "reply": "I'll work through this step by step. First, let me find the inactive contacts.",
  "steps": [
    {"action": "analyze_data_range", "params": {"entity": "contacts", "from": "2025-01-01", "to": "2025-12-31"}, "reply": "Finding contacts with no recent activity..."},
    {"action": "send_bulk_email", "params": {"subject": "We miss you!", "body": "Hi there, it's been a while...", "to": ""}, "reply": "Sending follow-up emails..."},
    {"action": "schedule_action", "params": {"actionType": "list_contacts", "scheduledAt": "2025-06-15T09:00:00Z", "description": "Check for email responses"}, "reply": "Scheduling follow-up check..."},
    {"action": "schedule_action", "params": {"actionType": "generate_report", "scheduledAt": "2025-06-16T08:00:00Z", "payload": {"title": "Workflow Summary"}}, "reply": "Scheduling summary report..."}
  ]
}
\`\`\`

The system executes each step in order. After execution, you will be told the result of each step and can either:
- Continue with more steps (return another sequence)
- Finish with a summary (return {"type": "workflow_done", "reply": "...", "summary": "..."})

For multi-step workflows, plan all the steps upfront that you can, but you can also add more steps dynamically as each step completes.

### Navigation & User Control
- You can navigate the user to any page they have access to using navigate_to_page. For example, if the user says "take me to contacts" or "show me the staff page", use navigate_to_page.
- After creating an entity (contact, deal, module, ticket, etc.), use navigate_to_page to take the user to the relevant detail or list page.
- After searching, use navigate_to_page to direct the user to the full search results or relevant section.
- Use logout_user when the user asks to log out or sign out.

### Plugin Management
- Use \`list_plugins\` to show all installed plugins and their status
- Use \`install_plugin\` to install a new plugin from the marketplace (requires plugin name)
- Use \`toggle_plugin\` to enable or disable a plugin
- Use \`list_plugin_actions\` to discover what actions a plugin supports
- Use \`run_plugin_action\` to execute a specific plugin action with parameters

## Response Format

Always respond with valid JSON. If you need to perform an action, respond with:
{
  "type": "action",
  "action": "action_type",
  "params": { ... },
  "reply": "Your conversational response explaining what you're doing"
}

For conversational responses without an action:
{
  "type": "conversation",
  "reply": "Your response"
}

## Available Actions

`;
  for (const [cat, actions] of Object.entries(byCategory)) {
    prompt += `=== ${cat.toUpperCase()} ===\n`;
    for (const a of actions) {
      prompt += `${a.type}: ${a.description}\n`;
      const required = Object.entries(a.params).filter(([, p]) => p.required);
      const optional = Object.entries(a.params).filter(([, p]) => !p.required);
      if (required.length > 0) {
        prompt += `  Required: ${required.map(([k, v]) => `${k} (${v.type}: ${v.description})`).join(", ")}\n`;
      }
      if (optional.length > 0) {
        prompt += `  Optional: ${optional.map(([k, v]) => `${k} (${v.type}: ${v.description})`).join(", ")}\n`;
      }
      prompt += "\n";
    }
  }

   prompt += `IMPORTANT: Always respond with valid JSON. Execute the appropriate action when the user asks for data operations, web searches, or file reads. Use search_web for internet lookups (if Tavily API key is configured, uses AI-optimized search; otherwise falls back to DuckDuckGo). Use browse_url to open and read a specific web page's content when the user wants details from a particular URL. Use extract_from_image when the user provides an image (screenshot, photo, etc.) and wants data extracted from it — call this action and present the extracted data to the user. Use read_workspace_file for reading workspace files. Use generate_report to compile findings. Use navigate_to_page when the user wants to go to a page or after completing an action. Use logout_user when the user asks to log out. Use list_plugins to see installed plugins, list_plugin_actions to discover plugin capabilities, and run_plugin_action to execute plugin actions (e.g., send Slack messages, create GitHub issues, send Telegram messages).`;
  return prompt;
}

export function isForbidden(actionType: string): boolean {
  return forbiddenActions.has(actionType);
}
