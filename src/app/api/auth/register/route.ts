import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createEmailVerification } from "@/lib/email-verification";
import nodemailer from "nodemailer";

export async function POST(req: Request) {
  try {
    const { name, email, password, workspaceName } = await req.json();

    if (!name || !email || !password || !workspaceName) {
      return NextResponse.json({ error: "All fields required" }, { status: 400 });
    }

    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
    }


    const existing = await db.User.get({ email });
    if (existing) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const slug = workspaceName.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");

    const workspace = await db.Workspace.insert({
      name: workspaceName,
      slug,
      plan: "starter",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const user = await db.User.insert({
      workspaceId: workspace.id,
      name,
      email,
      passwordHash,
      role: "superadmin",
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Send verification email
    if (user?.id) {
      try {
        const token = await createEmailVerification(user.id, email);
        const verifUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/verify-email?token=${token}`;
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST || "smtp.ethereal.email",
          port: Number(process.env.SMTP_PORT) || 587,
          secure: process.env.SMTP_SECURE === "true",
          auth: {
            user: process.env.SMTP_USER || "",
            pass: process.env.SMTP_PASS || "",
          },
        });
        await transporter.sendMail({
          from: process.env.SMTP_FROM || "noreply@oryn.com",
          to: email,
          subject: "Verify Your Oryn Email",
          html: `<p>Welcome to Oryn! Click <a href="${verifUrl}">here</a> to verify your email.</p>`,
        }).catch(() => {});
      } catch {}
    }

    // Auto-assign free trial subscription
    try {
      const freePlan = await db.SubscriptionPlan.query()
        .where("active", "=", true)
        .where("isGlobal", "=", true)
        .orderBy("price", "ASC")
        .first();
      if (freePlan) {
        const trialDays = freePlan.trialDays || 14;
        await db.Subscription.insert({
          workspaceId: workspace.id,
          planId: freePlan.id!,
          status: "trialing",
          startDate: new Date().toISOString(),
          nextBillingDate: new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString(),
          amount: 0,
          currency: "USD",
        });
      }
    } catch {}

    return NextResponse.json({ success: true, workspaceId: workspace.id });
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
