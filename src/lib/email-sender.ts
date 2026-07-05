import nodemailer from "nodemailer";
import { db } from "@/lib/db";

export async function getEmailConfig(workspaceId: number) {
  const config = await db.EmailConfig.get({ workspaceId });
  if (config?.smtpHost) return config;
  if (process.env.SMTP_HOST) {
    return {
      smtpHost: process.env.SMTP_HOST,
      smtpPort: Number(process.env.SMTP_PORT) || 587,
      smtpUser: process.env.SMTP_USER || "",
      smtpPass: process.env.SMTP_PASS || "",
      fromName: process.env.SMTP_FROM_NAME || "",
      fromEmail: process.env.SMTP_FROM || process.env.SMTP_USER || "",
    };
  }
  return null;
}

export async function sendEmailViaWorkspace(
  workspaceId: number,
  opts: { to: string | string[]; subject: string; html: string; text?: string; cc?: string[]; bcc?: string[]; attachments?: { filename: string; content: Buffer }[] }
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const config = await getEmailConfig(workspaceId);
  if (!config) {
    return { success: false, error: "SMTP not configured for this workspace. Configure email settings first." };
  }
  try {
    const transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      auth: config.smtpUser && config.smtpPass ? { user: config.smtpUser, pass: config.smtpPass } : undefined,
    });
    const info = await transporter.sendMail({
      from: config.fromName ? `"${config.fromName}" <${config.fromEmail || config.smtpUser}>` : config.fromEmail || config.smtpUser,
      to: Array.isArray(opts.to) ? opts.to.join(", ") : opts.to,
      cc: opts.cc?.join(", "),
      bcc: opts.bcc?.join(", "),
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
      attachments: opts.attachments?.map((a) => ({ filename: a.filename, content: a.content })),
    });
    return { success: true, messageId: info.messageId };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export function coldEmailHtml({ recipientName, body, senderName, senderCompany }: { recipientName: string; body: string; senderName: string; senderCompany?: string }): string {
  const company = senderCompany ? ` at ${senderCompany}` : "";
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;color:#1f2937;max-width:560px;margin:0 auto">
  <p style="font-size:14px;margin-bottom:16px">Hi ${recipientName},</p>
  <div style="font-size:14px;line-height:1.6;color:#374151">${body}</div>
  <p style="font-size:14px;margin-top:24px">Best regards,<br><strong>${senderName}</strong>${company}</p>
</body></html>`;
}

export function emailTemplateHtml({ content, companyName, logoUrl, brandColor }: { content: string; companyName?: string; logoUrl?: string; brandColor?: string }): string {
  const color = brandColor || "#2563eb";
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:0;margin:0;background:#f3f4f6">
  <table style="width:100%;max-width:600px;margin:0 auto;background:#fff">
    ${logoUrl || companyName ? `<tr><td style="padding:20px 24px;border-bottom:2px solid ${color}">
      ${logoUrl ? `<img src="${logoUrl}" style="max-height:50px;max-width:180px" alt="Logo" />` : ""}
      ${companyName ? `<span style="font-size:18px;font-weight:700;color:${color}">${companyName}</span>` : ""}
    </td></tr>` : ""}
    <tr><td style="padding:24px;font-size:14px;line-height:1.6;color:#374151">${content}</td></tr>
    <tr><td style="padding:16px 24px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;text-align:center">
      ${companyName ? `${companyName} &middot; ` : ""}This email was sent by Oryn CRM
    </td></tr>
  </table>
</body></html>`;
}
