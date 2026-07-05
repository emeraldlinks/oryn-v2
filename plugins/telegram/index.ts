import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

const TELEGRAM_API = "https://api.telegram.org/bot";

export const manifest: PluginManifest = {
  name: "telegram",
  displayName: "Telegram",
  version: "1.0.0",
  description: "Receive notifications and interact with your CRM via Telegram bot. Automate responses, get real-time alerts for deals, tickets, and more.",
  author: "Oryn",
  permissions: ["messages:read", "messages:write"],
  actions: [
    {
      name: "send_message",
      displayName: "Send Message",
      description: "Send a text message to a Telegram chat",
      inputFields: [
        { key: "chatId", label: "Chat ID", type: "text", required: true, placeholder: "@username or numeric ID" },
        { key: "text", label: "Message Text", type: "textarea", required: true },
        { key: "parseMode", label: "Parse Mode", type: "select", required: false, options: [{ label: "None", value: "" }, { label: "Markdown", value: "Markdown" }, { label: "HTML", value: "HTML" }] },
      ],
    },
    {
      name: "send_photo",
      displayName: "Send Photo",
      description: "Send a photo to a Telegram chat",
      inputFields: [
        { key: "chatId", label: "Chat ID", type: "text", required: true },
        { key: "photo", label: "Photo URL", type: "url", required: true },
        { key: "caption", label: "Caption", type: "textarea", required: false },
      ],
    },
  ],
  triggers: [],
  auth: [{
    type: "apikey",
    label: "Bot Token",
    description: "Your Telegram bot token from @BotFather",
    fields: [{ key: "botToken", label: "Bot Token", type: "password", required: true, placeholder: "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11" }],
  }],
};

export default class TelegramPlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("Telegram plugin loaded", "info");

    this.registerAction("send_message", async (ctx, params) => {
      const token = this.getToken(ctx);
      const body: Record<string, unknown> = {
        chat_id: params.chatId,
        text: params.text,
      };
      if (params.parseMode) body.parse_mode = params.parseMode;
      const res = await ctx.http.post(`${TELEGRAM_API}${token}/sendMessage`, body);
      if (!res.ok) throw new Error(`Telegram API error: ${res.status} ${JSON.stringify(res.data)}`);
      return { ok: true, messageId: (res.data as any)?.result?.message_id };
    });

    this.registerAction("send_photo", async (ctx, params) => {
      const token = this.getToken(ctx);
      const body: Record<string, unknown> = {
        chat_id: params.chatId,
        photo: params.photo,
      };
      if (params.caption) body.caption = params.caption;
      const res = await ctx.http.post(`${TELEGRAM_API}${token}/sendPhoto`, body);
      if (!res.ok) throw new Error(`Telegram API error: ${res.status} ${JSON.stringify(res.data)}`);
      return { ok: true, messageId: (res.data as any)?.result?.message_id };
    });
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("Telegram plugin installed. Configure a Bot Token in connection settings, then use send_message / send_photo actions in your flows.", "info");
  }

  async onUnload(_context: PluginContext): Promise<void> {
  }

  private getToken(ctx: PluginContext): string {
    const token = (ctx.connection as any)?.botToken || (ctx.config as any)?.botToken;
    if (!token) throw new Error("Telegram bot token not configured. Add a connection with a Bot Token.");
    return token;
  }
}
