import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sendEmailViaWorkspace, getEmailConfig } from "@/lib/email-sender";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const wsId = (session.user as any).workspaceId;

  const config = await getEmailConfig(wsId);
  if (!config) {
    return NextResponse.json({ success: false, message: "No SMTP configuration found. Configure email settings first." });
  }

  const result = await sendEmailViaWorkspace(wsId, {
    to: session.user.email!,
    subject: "Test email from Oryn CRM",
    html: "<p>This is a test email from your Oryn CRM email configuration.</p><p>If you received this, your SMTP settings are working correctly.</p>",
  });

  return NextResponse.json(result);
}
