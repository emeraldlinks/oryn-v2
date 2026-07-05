import { NextResponse } from "next/server";
import { WhatsAppClient, resolveWhatsAppConfig } from "@/lib/whatsapp/client";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const workspaceId = searchParams.get("workspace_id");
  if (!workspaceId) return new Response("Missing workspace_id", { status: 400 });

  const config = await resolveWhatsAppConfig(Number(workspaceId));
  if (!config || !config.verifyToken) {
    return new Response("WhatsApp not configured", { status: 404 });
  }

  return WhatsAppClient.verifyWebhook(mode, token, challenge, config.verifyToken);
}

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    const entries = payload.entry || [];

    for (const entry of entries) {
      for (const change of entry.changes || []) {
        if (change.field !== "messages") continue;
        const value = change.value;
        const messages = value.messages || [];
        const phoneNumberId = value.metadata?.phone_number_id;

        // Find the workspace by phoneNumberId
        const { db } = await import("@/lib/db");
        const config = await db.WhatsAppConfig.query()
          .where("phoneNumberId", "=", phoneNumberId)
          .where("active", "=", true)
          .first();
        if (!config) continue;

        for (const msg of messages) {
          const from = msg.from;
          const msgId = msg.id;
          const msgType = msg.type;
          let content = "";

          if (msgType === "text") {
            content = msg.text?.body || "";
          } else if (msgType === "button") {
            content = msg.button?.text || "";
          } else if (msgType === "interactive") {
            content = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || "";
          }

          // Mark as read
          try {
            const client = new WhatsAppClient({
              phoneNumberId: config.phoneNumberId,
              accessToken: config.accessToken,
              businessPhoneNumber: config.businessPhoneNumber,
            });
            await client.markAsRead(msgId);
          } catch {}

          // Log the incoming message
          if (content) {
            await db.Message.insert({
              workspaceId: config.workspaceId,
              channel: "whatsapp",
              direction: "inbound",
              fromAddress: from,
              toAddress: config.businessPhoneNumber,
              body: content,
              status: "received",
              externalId: msgId,
            });
          }

          // Trigger automation workflows
          try {
            const { triggerAutomation } = await import("@/lib/plugin-system/trigger");
            await triggerAutomation(config.workspaceId, "whatsapp:message_received", {
              from,
              messageId: msgId,
              content,
              type: msgType,
              phoneNumberId,
            });
          } catch {}
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
