import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

export const manifest: PluginManifest = {
  name: "slack",
  displayName: "Slack",
  version: "1.0.0",
  description: "Send notifications and messages to Slack channels",
  author: "Oryn",
  minOrynVersion: "1.0.0",
  permissions: ["messages:write", "settings:read"],
  hooks: [
    { hook: "ticket:created", description: "Notify Slack when a support ticket is created" },
    { hook: "invoice:paid", description: "Notify Slack when an invoice is paid" },
    { hook: "contact:created", description: "Notify Slack when a new contact is added" },
  ],
  actions: [
    { name: "send_message", displayName: "Send Message", description: "Send a message to a Slack channel", paramSchema: { type: "object", properties: { channel: { type: "string" }, text: { type: "string" } }, required: ["channel", "text"] } },
  ],
  triggers: [],
  configSchema: {
    type: "object",
    properties: {
      webhookUrl: { type: "string", description: "Slack incoming webhook URL" },
      defaultChannel: { type: "string", description: "Default channel for notifications" },
    },
    required: ["webhookUrl"],
  },
};

export default class SlackPlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    const webhookUrl = context.config.webhookUrl as string;
    if (!webhookUrl) {
      context.log("No webhookUrl configured, Slack plugin loaded in degraded mode", "warn");
    }

    this.registerHook("ticket:created", async (ctx, payload) => {
      await this.sendNotification(ctx, {
        channel: ctx.config.defaultChannel as string || "#support",
        text: `🎫 New ticket #${payload.id}: ${payload.subject}\nFrom: ${payload.contactName}\nPriority: ${payload.priority}`,
      });
    });

    this.registerHook("invoice:paid", async (ctx, payload) => {
      await this.sendNotification(ctx, {
        channel: ctx.config.defaultChannel as string || "#finance",
        text: `💰 Invoice #${payload.invoiceNumber} paid — $${payload.amount}\nClient: ${payload.clientName}`,
      });
    });

    this.registerHook("contact:created", async (ctx, payload) => {
      await this.sendNotification(ctx, {
        channel: ctx.config.defaultChannel as string || "#sales",
        text: `👤 New contact: ${payload.name} (${payload.email})`,
      });
    });

    this.registerAction("send_message", async (ctx, params) => {
      return this.sendNotification(ctx, params);
    });
  }

  async onUnload(_context: PluginContext): Promise<void> {
    // Cleanup if needed
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("Slack plugin installed", "info");
  }

  async onUninstall(context: PluginContext): Promise<void> {
    context.log("Slack plugin uninstalled", "info");
  }

  private async sendNotification(ctx: PluginContext, params: { channel: string; text: string }): Promise<any> {
    const webhookUrl = ctx.config.webhookUrl as string;
    if (!webhookUrl) throw new Error("webhookUrl not configured");

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: params.channel, text: params.text, mrkdwn: true }),
    });

    if (!res.ok) {
      const err = await res.text().catch(() => "");
      throw new Error(`Slack webhook error ${res.status}: ${err}`);
    }

    return { success: true, channel: params.channel };
  }
}
