import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { db } from "@/lib/db";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limiter";
import { validateCsrf, csrfError } from "@/lib/csrf";

const publicPaths = [
  "/login",
  "/register",
  "/forgot-password",
  "/api/auth",
  "/pay/",
  "/_next",
  "/favicon.ico",
  "/client/login",
  "/api/client/auth",
  "/api/payments/webhook",
  "/api/integrations/whatsapp/webhook",
  "/api/email-track",
  "/api/web-track",
  "/docs/",
  "/api/auth/verify-email",
];

const roleRoutes: Record<string, string> = {
  superadmin: "/superadmin",
  admin: "/admin",
  manager: "/manager",
  employee: "/employee",
  client: "/client",
};

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  const rateLimitKey = `${clientIp}:${path}`;

  const isPublic = publicPaths.some((p) => path.startsWith(p));

  // Rate limiting for auth endpoints
  if (path.startsWith("/api/auth") || path.startsWith("/api/client/auth")) {
    const result = checkRateLimit(rateLimitKey, { maxRequests: 10, windowMs: 60_000 });
    if (!result.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again later." },
        { status: 429, headers: rateLimitHeaders(rateLimitKey, { maxRequests: 10, windowMs: 60_000 }) }
      );
    }
    if (isPublic) return NextResponse.next();
  }

  // General API rate limiting
  if (path.startsWith("/api/") && !isPublic) {
    const result = checkRateLimit(rateLimitKey, { maxRequests: 100, windowMs: 60_000 });
    if (!result.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again later." },
        { status: 429, headers: rateLimitHeaders(rateLimitKey, { maxRequests: 100, windowMs: 60_000 }) }
      );
    }
  }

  if (isPublic) return NextResponse.next();

  const isStaffPath = path.startsWith("/admin/staff") || path.startsWith("/api/admin/staff");
  const isInventoryPath = path.startsWith("/admin/inventory") || path.startsWith("/api/admin/inventory");
  const isFeaturePath = isStaffPath || isInventoryPath;

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  const isApi = path.startsWith("/api/");

  // All API routes require a valid token
  if (isApi) {
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (isStaffPath) {
      const enabled = await checkFeature("canUseStaffManagement");
      if (!enabled) return NextResponse.json({ error: "Staff Management is disabled" }, { status: 403 });
    }
    if (isInventoryPath) {
      const enabled = await checkFeature("canUseInventory");
      if (!enabled) return NextResponse.json({ error: "Inventory is disabled" }, { status: 403 });
    }

    return NextResponse.next();
  }

  // Non-API public pages
  if (!token) {
    if (path.startsWith("/client")) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const wsId = token.workspaceId as number;

  async function checkFeature(feature: "canUseStaffManagement" | "canUseInventory"): Promise<boolean> {
    const val = token?.[feature];
    if (val !== undefined) return val;
    try {
      const quota = await db.WorkspaceQuota.get({ workspaceId: wsId });
      return quota ? quota[feature] : false;
    } catch { return false; }
  }

  if (isStaffPath) {
    const enabled = await checkFeature("canUseStaffManagement");
    if (!enabled) return NextResponse.json({ error: "Staff Management is disabled" }, { status: 403 });
  }

  if (isInventoryPath) {
    const enabled = await checkFeature("canUseInventory");
    if (!enabled) return NextResponse.json({ error: "Inventory is disabled" }, { status: 403 });
  }

  const role = token.role as string;
  const targetDashboard = roleRoutes[role];
  if (!targetDashboard) return NextResponse.next();

  const isOnCorrectDashboard = path.startsWith(targetDashboard);
  if (isOnCorrectDashboard) return NextResponse.next();

  const allowedPrefixes: Record<string, string[]> = {
    superadmin: ["/superadmin", "/admin"],
    admin: ["/admin", "/manager", "/employee"],
    manager: ["/manager", "/employee"],
    employee: ["/employee"],
  };

  const allowed = allowedPrefixes[role] || [];
  const isAllowed = allowed.some((p) => path.startsWith(p));

  if (!isAllowed && role !== "client" && (path === "/admin/ai" || path.startsWith("/admin/ai/"))) {
    return NextResponse.next();
  }

  if (!isAllowed) {
    return NextResponse.redirect(new URL(targetDashboard, request.url));
  }

  return NextResponse.next();
}
