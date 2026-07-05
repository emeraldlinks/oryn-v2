import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

export function validateCsrf(request: NextRequest): boolean {
  if (SAFE_METHODS.includes(request.method)) return true;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin) return false;
  try {
    const originUrl = new URL(origin);
    if (originUrl.host === host) return true;
    if (originUrl.hostname === "localhost" || originUrl.hostname === "127.0.0.1") return true;
    return false;
  } catch {
    return false;
  }
}

export function csrfError(): NextResponse {
  return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
}
