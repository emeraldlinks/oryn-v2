import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import crypto from "crypto";

function base32Encode(buf: Buffer): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function totpValidate(secretHex: string, token: string): boolean {
  if (!/^\d{6}$/.test(token)) return false;
  const secret = Buffer.from(secretHex, "hex");
  const time = Math.floor(Date.now() / 30000);
  // Check current and ±1 time step (30s window)
  for (let offset = -1; offset <= 1; offset++) {
    const counter = Buffer.alloc(8);
    const timeValue = BigInt(time + offset);
    for (let i = 7; i >= 0; i--) {
      counter[i] = Number((timeValue >> BigInt(8 * (7 - i))) & BigInt(0xff));
    }
    const hmac = crypto.createHmac("sha1", secret).update(counter).digest();
    const offsetBits = hmac[hmac.length - 1] & 0xf;
    const code =
      ((hmac[offsetBits] & 0x7f) << 24) |
      ((hmac[offsetBits + 1] & 0xff) << 16) |
      ((hmac[offsetBits + 2] & 0xff) << 8) |
      (hmac[offsetBits + 3] & 0xff);
    const totp = String(code % 1000000).padStart(6, "0");
    if (totp === token) return true;
  }
  return false;
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const setting = await db.TwoFactorSetting.get({ userId: Number((session.user as any).id) });

  return NextResponse.json({
    enabled: setting?.enabled || false,
    verifiedAt: setting?.verifiedAt || null,
  });
}

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = Number((session.user as any).id);
  const secret = crypto.randomBytes(20).toString("hex");
  const backupCodes = Array.from({ length: 10 }, () =>
    crypto.randomBytes(6).toString("hex")
  );

  const existing = await db.TwoFactorSetting.get({ userId });
  if (existing) {
    await db.TwoFactorSetting.update(
      { id: existing.id },
      { secret, backupCodes, enabled: false, verifiedAt: null }
    );
  } else {
    await db.TwoFactorSetting.insert({
      userId,
      secret,
      backupCodes,
      enabled: false,
    });
  }

  return NextResponse.json({
    secret: base32Encode(Buffer.from(secret, "hex")),
    qrCodeUrl: `otpauth://totp/Oryn:${session.user.email}?secret=${base32Encode(Buffer.from(secret, "hex"))}&issuer=Oryn`,
    backupCodes,
  });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { token } = body;
  if (!token) return NextResponse.json({ error: "Token is required" }, { status: 400 });
  if (!/^\d{6}$/.test(String(token))) {
    return NextResponse.json({ error: "Invalid token format" }, { status: 400 });
  }

  const userId = Number((session.user as any).id);
  const setting = await db.TwoFactorSetting.get({ userId });

  if (!setting || !setting.secret) {
    return NextResponse.json({ error: "2FA not initialized" }, { status: 400 });
  }

  if (!totpValidate(setting.secret, String(token))) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }

  await db.TwoFactorSetting.update(
    { id: setting.id },
    { verifiedAt: new Date().toISOString(), enabled: true }
  );

  return NextResponse.json({ success: true, enabled: true, verifiedAt: new Date().toISOString() });
}

export async function DELETE() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = Number((session.user as any).id);
  const setting = await db.TwoFactorSetting.get({ userId });

  if (setting) {
    await db.TwoFactorSetting.delete({ id: setting.id });
  }

  return NextResponse.json({ success: true });
}
