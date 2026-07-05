import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";

export async function POST(req: Request) {
  try {
    const { token, password } = await req.json();
    if (!token || !password) {
      return NextResponse.json({ error: "Token and password required" }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
    }

    const user = await db.User.query()
      .where("resetToken", "=", token)
      .where("resetTokenExpiresAt", ">", new Date().toISOString())
      .first();
    if (!user) return NextResponse.json({ error: "Invalid or expired token" }, { status: 400 });

    const passwordHash = await bcrypt.hash(password, 12);
    await db.User.update(
      { id: user.id },
      { passwordHash, resetToken: null, resetTokenExpiresAt: null }
    );

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Reset failed" }, { status: 500 });
  }
}
