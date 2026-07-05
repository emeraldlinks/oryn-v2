import { db } from "@/lib/db";
import type { Workflow } from "@/models/workflow";

const ACTION_HANDLERS: Record<string, (workflow: Workflow, action: any, entityData: any) => Promise<void>> = {
  async create_activity(workflow, action, entityData) {
    await db.Activity.insert({
      workspaceId: workflow.workspaceId,
      type: "automation",
      subject: action.params?.subject || "Automated Activity",
      description: typeof action.params?.description === "string"
        ? interpolate(action.params.description, entityData)
        : "Triggered by automation",
      contactId: entityData?.contactId || null,
      dealId: entityData?.dealId || null,
    });
  },

  async update_field(workflow, action, entityData) {
    const { entity, field, value } = action.params || {};
    if (!entity || !field || !entityData?.entityId) return;
    const modelMap: Record<string, any> = {
      contact: db.Contact,
      deal: db.Deal,
      ticket: db.Ticket,
      task: db.ProjectTask,
    };
    const model = modelMap[entity];
    if (!model) return;
    await model.update(
      { id: entityData.entityId, workspaceId: workflow.workspaceId },
      { [field]: interpolate(String(value), entityData) }
    );
  },

  async notify_user(workflow, action, entityData) {
    const message = interpolate(action.params?.message || "Automation triggered", entityData);
    const userId = action.params?.userId;
    if (userId) {
      await db.Notification.insert({
        workspaceId: workflow.workspaceId,
        userId,
        type: "automation",
        title: "Automation Alert",
        body: message,
      });
    }
  },

  async create_deal(workflow, action, entityData) {
    await db.Deal.insert({
      workspaceId: workflow.workspaceId,
      title: interpolate(action.params?.title || "New Deal", entityData),
      value: action.params?.value || 0,
      stage: action.params?.stage || "lead",
      contactId: entityData?.contactId || null,
    });
  },

  async webhook(workflow, action, _entityData) {
    const url = action.params?.url;
    if (url) {
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflowId: workflow.id, action }),
      }).catch(() => {});
    }
  },
};

export async function evaluateWorkflowTriggers(
  workspaceId: number,
  eventType: string,
  payload: Record<string, unknown>
): Promise<void> {
  const workflows = await db.Workflow.query()
    .where("workspaceId", "=", workspaceId)
    .where("triggerType", "=", eventType)
    .where("active", "=", true)
    .get();

  for (const workflow of workflows) {
    try {
      const triggerConfig = typeof workflow.triggerConfig === "object" && workflow.triggerConfig
        ? workflow.triggerConfig as Record<string, unknown>
        : {};
      const conditionField = triggerConfig.conditionField as string | undefined;
      const conditionValue = triggerConfig.conditionValue as string | undefined;

      if (conditionField && conditionValue !== undefined) {
        const actualValue = String(payload[conditionField] ?? "");
        if (!matchesCondition(actualValue, conditionValue, triggerConfig.conditionOperator as string | undefined)) {
          continue;
        }
      }

      const actions = Array.isArray(workflow.actions) ? workflow.actions : [];
      for (const action of actions) {
        const handler = ACTION_HANDLERS[action.type as string];
        if (handler) {
          await handler(workflow, action, payload);
        }
      }

      await db.Workflow.update(
        { id: workflow.id!, workspaceId },
        { runCount: (workflow.runCount || 0) + 1 }
      );
    } catch (err) {
      console.error(`[automation] Workflow #${workflow.id} failed:`, err);
    }
  }
}

function interpolate(template: string, data: Record<string, unknown>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => String(data[key] ?? `{{${key}}}`));
}

function matchesCondition(actual: string, expected: string, operator?: string): boolean {
  switch (operator || "eq") {
    case "eq": return actual === expected;
    case "neq": return actual !== expected;
    case "contains": return actual.includes(expected);
    case "starts_with": return actual.startsWith(expected);
    case "gt": return Number(actual) > Number(expected);
    case "lt": return Number(actual) < Number(expected);
    default: return actual === expected;
  }
}
