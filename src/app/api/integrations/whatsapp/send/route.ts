import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { WhatsAppClient, resolveWhatsAppConfig } from "@/lib/whatsapp/client";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const workspaceId = Number((session.user as any).workspaceId);
  const config = await resolveWhatsAppConfig(workspaceId);
  if (!config) return NextResponse.json({ error: "WhatsApp not configured" }, { status: 400 });

  const body = await req.json();
  const { to, type, content, caption, filename, previewUrl } = body;
  if (!to || !type || !content) {
    return NextResponse.json({ error: "to, type, and content are required" }, { status: 400 });
  }

  try {
    const client = new WhatsAppClient(config);
    let result;

    switch (type) {
      case "text":
        result = await client.sendText(to, content, previewUrl);
        break;
      case "image":
        result = await client.sendImage(to, content, caption);
        break;
      case "document":
        result = await client.sendDocument(to, content, filename, caption);
        break;
      case "template":
        result = await client.sendTemplate(to, content);
        break;
      case "interactive":
        result = await client.sendButtonList(to, content, body.buttons || []);
        break;
      default:
        return NextResponse.json({ error: `Unsupported type: ${type}` }, { status: 400 });
    }

    const { db } = await import("@/lib/db");
    await db.Message.insert({
      workspaceId,
      channel: "whatsapp",
      direction: "outbound",
      fromAddress: config.businessPhoneNumber,
      toAddress: to,
      body: content,
      status: "sent",
      externalId: result.messages?.[0]?.id,
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Send failed" }, { status: 500 });
  }
}
