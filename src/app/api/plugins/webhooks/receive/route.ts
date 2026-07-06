import { NextResponse } from "next/server";
import { webhookManager } from "@/lib/plugin-system/webhook";

// External webhook receiver — called by external services (GitHub, Stripe, etc.)
// POST /api/plugins/webhooks/receive?workspace_id=X&type=github:push
export async function POST(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const workspaceId = searchParams.get("workspace_id");
    const triggerType = searchParams.get("type");

    if (!workspaceId || !triggerType) {
      return NextResponse.json({ error: "workspace_id and type are required" }, { status: 400 });
    }

    const payload = await req.json();
    const headers = Object.fromEntries(req.headers.entries());

    // Fire the webhook asynchronously
    webhookManager.handleIncomingWebhook(
      Number(workspaceId),
      triggerType,
      payload,
      headers
    ).catch((err) => {
      console.error(`[webhook-receiver] Error handling ${triggerType}:`, err.message);
    });

    return NextResponse.json({ success: true, received: true });
  } catch {
    return NextResponse.json({ error: "Failed to process webhook" }, { status: 500 });
  }
}

// GET for webhook verification (GitHub, etc.)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const challenge = searchParams.get("challenge");
  if (challenge) return new Response(challenge);

  return NextResponse.json({ ok: true });
}
