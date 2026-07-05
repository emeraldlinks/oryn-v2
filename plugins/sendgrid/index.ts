import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

const SENDGRID_API = "https://api.sendgrid.com/v3";

export const manifest: PluginManifest = {
  name: "sendgrid",
  displayName: "SendGrid Email",
  version: "1.0.0",
  description: "Enhanced email delivery via SendGrid API with open/click tracking, templates, and advanced analytics for your marketing campaigns.",
  author: "Oryn",
  permissions: ["messages:write", "settings:write"],
  actions: [
    {
      name: "send_email",
      displayName: "Send Email",
      description: "Send an email via SendGrid",
      inputFields: [
        { key: "from", label: "From Email", type: "text", required: true, placeholder: "sender@example.com" },
        { key: "fromName", label: "From Name", type: "text", required: false },
        { key: "to", label: "To Email", type: "text", required: true, placeholder: "recipient@example.com" },
        { key: "subject", label: "Subject", type: "text", required: true },
        { key: "content", label: "Content (plain text or HTML)", type: "textarea", required: true },
        { key: "contentType", label: "Content Type", type: "select", required: false, options: [{ label: "Plain Text", value: "text/plain" }, { label: "HTML", value: "text/html" }] },
      ],
    },
    {
      name: "send_template_email",
      displayName: "Send Template Email",
      description: "Send an email using a SendGrid dynamic template",
      inputFields: [
        { key: "from", label: "From Email", type: "text", required: true },
        { key: "fromName", label: "From Name", type: "text", required: false },
        { key: "to", label: "To Email", type: "text", required: true },
        { key: "templateId", label: "Template ID", type: "text", required: true, placeholder: "d-xxxxxxxxxxxx" },
        { key: "dynamicData", label: "Dynamic Data (JSON)", type: "textarea", required: false, placeholder: '{"name": "John", "link": "..."}' },
      ],
    },
  ],
  triggers: [],
  auth: [{
    type: "apikey",
    label: "API Key",
    description: "Your SendGrid API key",
    fields: [{ key: "apiKey", label: "API Key", type: "password", required: true, placeholder: "SG.xxxxxxxxxxxxxxxx" }],
  }],
};

export default class SendGridPlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("SendGrid plugin loaded", "info");

    this.registerAction("send_email", async (ctx, params) => {
      const personalizations = [{ to: [{ email: params.to }], subject: params.subject }];
      const from = { email: params.from };
      if (params.fromName) from["name" as keyof typeof from] = params.fromName as string;
      const content = [{ type: (params.contentType as string) || "text/plain", value: params.content }];
      const body = { personalizations, from, content };
      const res = await ctx.http.post(`${SENDGRID_API}/mail/send`, body);
      if (!res.ok) throw new Error(`SendGrid API error: ${res.status} ${JSON.stringify(res.data)}`);
      return { messageId: (res.headers as any)["x-message-id"], status: "sent" };
    });

    this.registerAction("send_template_email", async (ctx, params) => {
      let dynamicTemplateData: Record<string, unknown> = {};
      if (params.dynamicData) {
        try { dynamicTemplateData = JSON.parse(params.dynamicData as string); } catch { dynamicTemplateData = { _raw: params.dynamicData }; }
      }
      const personalizations = [{
        to: [{ email: params.to }],
        dynamic_template_data: dynamicTemplateData,
      }];
      const from = { email: params.from };
      if (params.fromName) from["name" as keyof typeof from] = params.fromName as string;
      const body = { personalizations, from, template_id: params.templateId };
      const res = await ctx.http.post(`${SENDGRID_API}/mail/send`, body);
      if (!res.ok) throw new Error(`SendGrid API error: ${res.status} ${JSON.stringify(res.data)}`);
      return { messageId: (res.headers as any)["x-message-id"], status: "sent" };
    });
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("SendGrid plugin installed. Configure your API Key in connection settings, then use email actions in your flows.", "info");
  }

  async onUnload(_context: PluginContext): Promise<void> {
  }
}
