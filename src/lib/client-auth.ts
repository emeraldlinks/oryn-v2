import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import crypto from "crypto";

const JWT_SECRET = process.env.NEXTAUTH_SECRET || "oryn-client-secret-change-in-production";

export interface ClientTokenPayload {
  contactId: number;
  workspaceId: number;
  shortId: string;
  role: "client";
  iat?: number;
  exp?: number;
}

export function signClientToken(payload: Omit<ClientTokenPayload, "iat" | "exp" | "role">): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({
    ...payload,
    role: "client" as const,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 86400 * 7, // 7 days
  })).toString("base64url");
  const signature = crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

export function verifyClientToken(token: string): ClientTokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const signature = crypto.createHmac("sha256", JWT_SECRET).update(`${parts[0]}.${parts[1]}`).digest("base64url");
    if (signature !== parts[2]) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    if (payload.role !== "client") return null;
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload as ClientTokenPayload;
  } catch {
    return null;
  }
}

export interface AuthResult {
  contactId: number;
  workspaceId: number;
  shortId: string;
  role: "client" | string;
  isClient: boolean;
}

/**
 * Resolves the authenticated user for client routes.
 * Checks: 1) NextAuth session (admin/employee viewing client data)
 *         2) Client JWT bearer token (client accessing their own data)
 */
export async function resolveClientAuth(req: Request): Promise<AuthResult | NextResponse> {
  // Check NextAuth session first (for employees/admins)
  const session = await getServerSession(authOptions);
  if (session?.user) {
    return {
      contactId: 0,
      workspaceId: Number(session.user.workspaceId),
      shortId: "",
      role: session.user.role as string,
      isClient: false,
    };
  }

  // Check client JWT from Authorization header
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const payload = verifyClientToken(token);
    if (payload) {
      return {
        contactId: payload.contactId,
        workspaceId: payload.workspaceId,
        shortId: payload.shortId,
        role: "client",
        isClient: true,
      };
    }
  }

  return NextResponse.json({ error: "Unauthorized" }, { status: 401 }) as NextResponse;
}

export function hashAccessCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}
