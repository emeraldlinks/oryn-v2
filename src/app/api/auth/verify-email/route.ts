import { NextResponse } from "next/server";
import { verifyEmailToken } from "@/lib/email-verification";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");
  if (!token) return NextResponse.json({ error: "Missing token" }, { status: 400 });

  const userId = await verifyEmailToken(token);
  if (!userId) return NextResponse.json({ error: "Invalid or expired token" }, { status: 400 });

  return NextResponse.redirect(new URL("/login?verified=true", req.url));
}
