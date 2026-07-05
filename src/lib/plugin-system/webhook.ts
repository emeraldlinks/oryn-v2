import { db } from "@/lib/db";
import { workflowEngine } from "./workflow";
import { triggerAutomation } from "./trigger";

export class WebhookManager {
  private receivers = new Map<string, { pluginId: number; workspaceId: number; triggerType: string }[]>();

  async registerWebhook(workspaceId: number, pluginId: number, triggerType: string, webhookUrl: string): Promise<void> {
    const existing = await db.PluginWebhook.query()
      .where("workspaceId", "=", workspaceId)
      .where("pluginId", "=", pluginId)
      .where("triggerType", "=", triggerType)
      .first();

    if (existing) {
      await db.PluginWebhook.update(
        { id: existing.id, workspaceId },
        { webhookUrl, status: "active" }
      );
    } else {
      await db.PluginWebhook.insert({
        workspaceId,
        pluginId,
        triggerType,
        webhookUrl,
        status: "active",
        verificationToken: this.generateToken(),
      });
    }
  }

  async unregisterWebhook(id: number, workspaceId: number): Promise<void> {
    await db.PluginWebhook.delete({ id, workspaceId });
  }

  async handleIncomingWebhook(
    workspaceId: number,
    triggerType: string,
    payload: Record<string, unknown>,
    headers?: Record<string, string>
  ): Promise<void> {
    const webhooks = await db.PluginWebhook.query()
      .where("workspaceId", "=", workspaceId)
      .where("triggerType", "=", triggerType)
      .where("status", "=", "active")
      .get();

    for (const wh of webhooks) {
      await db.PluginWebhook.update(
        { id: wh.id!, workspaceId },
        {
          deliveryCount: (wh.deliveryCount || 0) + 1,
          lastDeliveryAt: new Date().toISOString(),
        }
      );
    }

    // Fire automation triggers for matching workflows
    await triggerAutomation(workspaceId, triggerType, {
      ...payload,
      _webhook: true,
      _receivedAt: new Date().toISOString(),
      _headers: headers,
    });
  }

  async getWebhooksForWorkspace(workspaceId: number) {
    return db.PluginWebhook.query()
      .where("workspaceId", "=", workspaceId)
      .get();
  }

  private generateToken(): string {
    return `wh_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export const webhookManager = new WebhookManager();
