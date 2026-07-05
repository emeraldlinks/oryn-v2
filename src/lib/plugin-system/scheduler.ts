import { db } from "@/lib/db";
import { pluginRegistry } from "./registry";
import { workflowEngine } from "./workflow";
import { globalRateLimiter } from "./rate-limiter";
import type { HttpClient, PluginCache } from "@/lib/plugin-sdk/types";

interface ScheduledJob {
  workflowId: number;
  workspaceId: number;
  intervalMs: number;
  lastRun?: number;
  timerId?: ReturnType<typeof setInterval>;
}

const activeJobs = new Map<number, ScheduledJob>();

export class PluginScheduler {
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  start(): void {
    if (this.checkInterval) return;

    // Check every 30 seconds for polling and scheduled workflows
    this.checkInterval = setInterval(() => this.tick(), 30000);

    // Do initial load
    this.tick();
  }

  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    for (const [, job] of activeJobs) {
      if (job.timerId) clearInterval(job.timerId);
    }
    activeJobs.clear();
  }

  private async tick(): Promise<void> {
    try {
      // Find active polling workflows
      const workflows = await db.Workflow.query()
        .where("active", "=", true)
        .where("triggerType", "=", "polling")
        .get();

      for (const workflow of workflows) {
        const config = workflow.triggerConfig as any;
        const intervalMs = (config?.pollInterval || 5) * 60000;
        const wsId = workflow.workspaceId;

        let job = activeJobs.get(workflow.id!);
        const now = Date.now();

        if (!job) {
          job = {
            workflowId: workflow.id!,
            workspaceId: wsId,
            intervalMs,
            lastRun: 0,
          };
          activeJobs.set(workflow.id!, job);
        }

        if (now - (job.lastRun || 0) >= job.intervalMs) {
          job.lastRun = now;
          this.executePollingTrigger(workflow.id!, wsId, config).catch((err) => {
            console.error(`[scheduler] Poll ${workflow.name} failed:`, err.message);
          });
        }
      }

      // Check scheduled workflows
      const scheduledWorkflows = await db.Workflow.query()
        .where("active", "=", true)
        .where("triggerType", "=", "scheduled")
        .get();

      for (const workflow of scheduledWorkflows) {
        const config = workflow.triggerConfig as any;
        const schedule = config?.schedule;
        if (!schedule) continue;

        const now = new Date();
        const lastRun = workflow.lastRunAt ? new Date(workflow.lastRunAt).getTime() : 0;

        if (this.shouldRun(schedule, now, lastRun)) {
          this.executeScheduledWorkflow(workflow.id!, workflow.workspaceId, config).catch((err) => {
            console.error(`[scheduler] Scheduled ${workflow.name} failed:`, err.message);
          });
        }
      }
    } catch (err) {
      console.error("[scheduler] Tick error:", err);
    }
  }

  private shouldRun(schedule: string, now: Date, lastRun: number): boolean {
    // ISO datetime or cron-like intervals
    if (schedule.startsWith("PT")) {
      // ISO 8601 duration
      const match = schedule.match(/PT?(\d+)([MH])/);
      if (!match) return false;
      const value = parseInt(match[1]);
      const unit = match[2];
      const intervalMs = unit === "H" ? value * 3600000 : value * 60000;
      return now.getTime() - lastRun >= intervalMs;
    }

    // Simple intervals: "5m", "1h", "30m"
    const simpleMatch = schedule.match(/^(\d+)(m|h)$/);
    if (simpleMatch) {
      const value = parseInt(simpleMatch[1]);
      const unit = simpleMatch[2];
      const intervalMs = unit === "h" ? value * 3600000 : value * 60000;
      return now.getTime() - lastRun >= intervalMs;
    }

    // Default: run if not run in last 5 minutes
    return now.getTime() - lastRun >= 300000;
  }

  private async executePollingTrigger(workflowId: number, workspaceId: number, config: any): Promise<void> {
    const pluginId = config.pluginId;
    if (!pluginId) return;

    const plugin = await db.Plugin.query().where("id", "=", pluginId).where("workspaceId", "=", workspaceId).first();
    if (!plugin || plugin.status !== "active") return;

    const entry = pluginRegistry.get(plugin.name);
    if (!entry?.loaded || !entry.instance) return;

    const handler = entry.instance.getTriggerHandler(config.triggerName || "poll");
    if (!handler) return;

    if (!globalRateLimiter.canExecute(plugin.name)) return;

    const connection = config.connectionId
      ? await db.PluginConnection.query().where("id", "=", config.connectionId).first()
      : null;

    const ctx = {
      workspaceId,
      pluginId: plugin.id!,
      pluginName: plugin.name,
      pluginVersion: plugin.version,
      config: (plugin.config as Record<string, unknown>) || {},
      connectionId: connection?.id,
      connection: connection ? { ...(connection.credentials as any), accessToken: connection.accessToken } : undefined,
      db,
      log: (msg: string, level = "info") => console.log(`[plugin:${plugin.name}] ${level}: ${msg}`),
      get http(): HttpClient { return createHttpClient(ctx as any); },
      get cache(): PluginCache { return createPluginCache(ctx as any); },
    };

    const result = await handler(ctx, config);
    if (result.items?.length > 0) {
      for (const item of result.items) {
        await workflowEngine.execute(workflowId, workspaceId, item);
      }
    }
  }

  private async executeScheduledWorkflow(workflowId: number, workspaceId: number, _config: any): Promise<void> {
    await workflowEngine.execute(workflowId, workspaceId, { triggeredAt: new Date().toISOString() });
  }

  async triggerWorkflow(workflowId: number, workspaceId: number, payload: Record<string, unknown>): Promise<void> {
    await workflowEngine.execute(workflowId, workspaceId, payload);
  }
}

function createHttpClient(_ctx: any): HttpClient {
  async function request<T = unknown>(opts: any): Promise<{ status: number; statusText: string; headers: Record<string, string>; data: T; ok: boolean }> {
    const url = new URL(opts.url);
    if (opts.params) {
      Object.entries(opts.params).forEach(([k, v]) => url.searchParams.set(k, v));
    }
    const headers: Record<string, string> = { ...(opts.headers || {}) };
    if (opts.body && typeof opts.body === "object" && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url.toString(), {
      method: opts.method || "GET",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
    const contentType = res.headers.get("content-type") || "";
    const data: T = contentType.includes("application/json") ? await res.json() : (await res.text()) as T;
    return { status: res.status, statusText: res.statusText, headers: Object.fromEntries(res.headers.entries()), data, ok: res.ok };
  }
  return {
    request,
    get: <T>(url: string, opts?: any) => request<T>({ ...opts, method: "GET", url }),
    post: <T>(url: string, body?: unknown, opts?: any) => request<T>({ ...opts, method: "POST", url, body }),
    put: <T>(url: string, body?: unknown, opts?: any) => request<T>({ ...opts, method: "PUT", url, body }),
    patch: <T>(url: string, body?: unknown, opts?: any) => request<T>({ ...opts, method: "PATCH", url, body }),
    delete: <T>(url: string, opts?: any) => request<T>({ ...opts, method: "DELETE", url }),
  };
}

function createPluginCache(_ctx: any): PluginCache {
  const memory = new Map<string, { value: unknown; expiresAt: number }>();
  return {
    async get<T = unknown>(key: string): Promise<T | null> {
      const entry = memory.get(key);
      if (entry && entry.expiresAt > Date.now()) return entry.value as T;
      memory.delete(key);
      return null;
    },
    async set(key: string, value: unknown, ttlMs = 60000): Promise<void> {
      memory.set(key, { value, expiresAt: Date.now() + ttlMs });
    },
    async delete(key: string): Promise<void> { memory.delete(key); },
    async clear(): Promise<void> { memory.clear(); },
  };
}

export const pluginScheduler = new PluginScheduler();
