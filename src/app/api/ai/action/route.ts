import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { executeAction, actionDefinitions, isForbidden } from "@/lib/ai/actions";
import type { ActionContext } from "@/lib/ai/types";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const role = String(session.user.role);
  const canStaff = Boolean((session.user as any).canUseStaffManagement);
  const canInventory = Boolean((session.user as any).canUseInventory);

  const visible = actionDefinitions.filter((a) => {
    if (!["superadmin", "admin", "manager", "employee"].includes(role)) return false;
    const hierarchy = ["superadmin", "admin", "manager", "employee", "client"];
    if (hierarchy.indexOf(role) > hierarchy.indexOf(a.minRole)) return false;
    if (a.requiredFeature === "staff" && !canStaff) return false;
    if (a.requiredFeature === "inventory" && !canInventory) return false;
    return true;
  });

  return NextResponse.json({ actions: visible });
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const wsId = Number((session.user as any).workspaceId);
  const userId = Number(session.user.id);
  const userRole = String(session.user.role);
  const userEmail = String(session.user.email || "");
  const canUseStaffManagement = Boolean((session.user as any).canUseStaffManagement);
  const canUseInventory = Boolean((session.user as any).canUseInventory);

  const body = await req.json();
  const { action: actionType, params = {}, conversationId } = body;

  if (!actionType) {
    return NextResponse.json({ error: "action is required" }, { status: 400 });
  }

  if (isForbidden(actionType)) {
    return NextResponse.json({ error: "This action is not permitted" }, { status: 403 });
  }

  const ctx: ActionContext = { wsId, userId, userRole, userEmail, canUseStaffManagement, canUseInventory };

  const actionLog = await db.AIAction.insert({
    workspaceId: wsId,
    userId,
    conversationId: conversationId || null,
    actionType,
    actionPayload: params,
    status: "pending",
  });

  try {
    const result = await executeAction(actionType, params, ctx);

    await db.AIAction.update(
      { id: actionLog.id, workspaceId: wsId },
      { status: "completed", result: result as Record<string, unknown> }
    );

    return NextResponse.json({ status: "success", result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";

    await db.AIAction.update(
      { id: actionLog.id, workspaceId: wsId },
      { status: "failed", errorMessage: message }
    );

    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
