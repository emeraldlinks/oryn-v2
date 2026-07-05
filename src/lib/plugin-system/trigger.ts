import { pluginRegistry } from "./registry";
import { db } from "@/lib/db";

interface TriggerEvent {
  type: string;
  workspaceId: number;
  payload: Record<string, unknown>;
}

export async function triggerAutomation(
  workspaceId: number,
  eventType: string,
  payload: Record<string, unknown>
): Promise<void> {
  // Execute plugin hooks for this event
  await pluginRegistry.executeHook(`trigger:${eventType}`, payload, workspaceId);

  // Check workspace automation workflows for matching triggers
  try {
    const { evaluateWorkflowTriggers } = await import("@/lib/automations");
    await evaluateWorkflowTriggers(workspaceId, eventType, payload);
  } catch {}
}

export function createTriggerEvent(
  workspaceId: number,
  eventType: string,
  payload: Record<string, unknown>
): TriggerEvent {
  return { type: eventType, workspaceId, payload };
}

export async function registerPluginTrigger(
  pluginId: number,
  workspaceId: number,
  triggerType: string,
  displayName: string,
  description?: string,
  configSchema?: Record<string, unknown>
): Promise<void> {
  const existing = await db.PluginTrigger.query()
    .where("pluginId", "=", pluginId)
    .where("triggerType", "=", triggerType)
    .first();

  if (existing) {
    await db.PluginTrigger.update({ id: existing.id, workspaceId }, { displayName, description, configSchema, active: true });
  } else {
    await db.PluginTrigger.insert({ pluginId, workspaceId, triggerType, displayName, description, configSchema, active: true });
  }
}

export async function registerPluginAction(
  pluginId: number,
  workspaceId: number,
  actionType: string,
  displayName: string,
  description?: string,
  paramSchema?: Record<string, unknown>
): Promise<void> {
  const existing = await db.PluginAction.query()
    .where("pluginId", "=", pluginId)
    .where("actionType", "=", actionType)
    .first();

  if (existing) {
    await db.PluginAction.update({ id: existing.id, workspaceId }, { displayName, description, paramSchema, active: true });
  } else {
    await db.PluginAction.insert({ pluginId, workspaceId, actionType, displayName, description, paramSchema, active: true });
  }
}
