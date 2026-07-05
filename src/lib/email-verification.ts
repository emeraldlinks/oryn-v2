import { db } from "./db";

export function generateVerificationToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function createEmailVerification(
  userId: number,
  email: string
): Promise<string> {
  const token = generateVerificationToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await db.EmailVerification?.insert({
    userId,
    email,
    token,
    expiresAt,
    used: false,
  });

  return token;
}

export async function verifyEmailToken(token: string): Promise<number | null> {
  const record = await db.EmailVerification?.query()
    .where("token", "=", token)
    .where("used", "=", false)
    .where("expiresAt", ">", new Date().toISOString())
    .first();
  if (!record) return null;

  await db.EmailVerification?.update({ id: record.id }, { used: true });
  await db.User.update({ id: record.userId }, { emailVerified: true, email: record.email });
  return record.userId;
}
