import type { WhatsAppConfig, WhatsAppMessage, WhatsAppSendResult, WhatsAppMediaResult } from "./types";

const API_VERSION = "v21.0";
const BASE_URL = "https://graph.facebook.com";

export class WhatsAppClient {
  private config: WhatsAppConfig;

  constructor(config: WhatsAppConfig) {
    this.config = config;
  }

  private get apiUrl() {
    return `${BASE_URL}/${API_VERSION}/${this.config.phoneNumberId}`;
  }

  private get headers() {
    return {
      Authorization: `Bearer ${this.config.accessToken}`,
      "Content-Type": "application/json",
    };
  }

  async sendMessage(msg: WhatsAppMessage): Promise<WhatsAppSendResult> {
    const res = await fetch(`${this.apiUrl}/messages`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(msg),
    });
    if (!res.ok) {
      const err = await res.text().catch(() => "");
      throw new Error(`WhatsApp API error ${res.status}: ${err}`);
    }
    return res.json();
  }

  async sendText(to: string, body: string, previewUrl = false): Promise<WhatsAppSendResult> {
    return this.sendMessage({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body, preview_url: previewUrl },
    });
  }

  async sendTemplate(
    to: string,
    templateName: string,
    languageCode = "en",
    components?: WhatsAppMessage["template"]["components"]
  ): Promise<WhatsAppSendResult> {
    return this.sendMessage({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: { name: templateName, language: { code: languageCode }, components },
    });
  }

  async sendImage(to: string, link: string, caption?: string): Promise<WhatsAppSendResult> {
    return this.sendMessage({
      messaging_product: "whatsapp", to, type: "image",
      image: { link, caption },
    });
  }

  async sendDocument(to: string, link: string, filename?: string, caption?: string): Promise<WhatsAppSendResult> {
    return this.sendMessage({
      messaging_product: "whatsapp", to, type: "document",
      document: { link, filename, caption },
    });
  }

  async sendButtonList(to: string, body: string, buttons: { id: string; title: string }[]): Promise<WhatsAppSendResult> {
    return this.sendMessage({
      messaging_product: "whatsapp", to, type: "interactive",
      interactive: {
        type: "list",
        body: { text: body },
        action: { sections: [{ title: "Options", rows: buttons.map((b) => ({ id: b.id, title: b.title })) }] },
      },
    });
  }

  async getMedia(mediaId: string): Promise<WhatsAppMediaResult> {
    const res = await fetch(`${BASE_URL}/${API_VERSION}/${mediaId}`, { headers: this.headers });
    if (!res.ok) throw new Error(`Failed to get media: ${res.status}`);
    return res.json();
  }

  async downloadMedia(mediaUrl: string): Promise<Buffer> {
    const res = await fetch(mediaUrl, { headers: { Authorization: `Bearer ${this.config.accessToken}` } });
    if (!res.ok) throw new Error(`Failed to download media: ${res.status}`);
    const buf = await res.arrayBuffer();
    return Buffer.from(buf);
  }

  async markAsRead(messageId: string): Promise<void> {
    await fetch(`${this.apiUrl}/messages`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId }),
    });
  }

  static verifyWebhook(mode: string | null, token: string | null, challenge: string | null, verifyToken: string): Response {
    if (mode === "subscribe" && token === verifyToken && challenge) {
      return new Response(challenge, { status: 200 });
    }
    return new Response("Verification failed", { status: 403 });
  }
}

export async function resolveWhatsAppConfig(workspaceId: number): Promise<WhatsAppConfig | null> {
  const { db } = await import("@/lib/db");
  const record = await db.WhatsAppConfig.query()
    .where("workspaceId", "=", workspaceId)
    .where("active", "=", true)
    .first();
  if (!record) return null;
  return {
    phoneNumberId: record.phoneNumberId,
    accessToken: record.accessToken,
    businessPhoneNumber: record.businessPhoneNumber,
    verifyToken: record.verifyToken || undefined,
    webhookSecret: record.webhookSecret || undefined,
  };
}
