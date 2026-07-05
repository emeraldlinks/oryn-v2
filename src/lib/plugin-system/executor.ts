import { db } from "@/lib/db";
import { pluginRegistry } from "./registry";
import { authManager } from "./auth-manager";
import { globalRateLimiter } from "./rate-limiter";
import type { PluginContext } from "@/lib/plugin-sdk/types";

interface ExecutionOptions {
  workspaceId: number;
  pluginId: number;
  actionType: string;
  params: Record<string, unknown>;
  connectionId?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  timeout?: number;
  isTest?: boolean;
  workflowId?: number;
  runId?: number;
}

interface ExecutionResult {
  success: boolean;
  data?: unknown;
  error?: { message: string; code?: string; retryable?: boolean };
  duration: number;
  attemptCount: number;
}

export class PluginExecutor {
  async execute(options: ExecutionOptions): Promise<ExecutionResult> {
    const {
      workspaceId, pluginId, actionType, params,
      connectionId, maxRetries = 0, retryDelayMs = 1000,
      timeout = 60000, isTest = false,
    } = options;

    const startTime = Date.now();
    let attemptCount = 0;

    const plugin = await db.Plugin.query().where("id", "=", pluginId).where("workspaceId", "=", workspaceId).first();
    if (!plugin) throw new Error(`Plugin #${pluginId} not found in workspace ${workspaceId}`);
    if (plugin.status !== "active") throw new Error(`Plugin "${plugin.name}" is ${plugin.status}, not active`);

    if (!globalRateLimiter.canExecute(plugin.name)) {
      const waited = await globalRateLimiter.waitForSlot(plugin.name, 10000);
      if (!waited) {
        return {
          success: false,
          error: { message: "Rate limit exceeded for this plugin", code: "RATE_LIMITED", retryable: true },
          duration: Date.now() - startTime,
          attemptCount: 0,
        };
      }
    }

    let connection: any = null;
    if (connectionId) {
      connection = await authManager.getConnection(workspaceId, connectionId);
      if (!connection) throw new Error(`Connection #${connectionId} not found`);
      await authManager.refreshTokenIfNeeded(workspaceId, connectionId);
    }

    const entry = pluginRegistry.get(plugin.name);
    if (!entry?.loaded || !entry.instance) {
      throw new Error(`Plugin "${plugin.name}" is not loaded`);
    }

    const handler = entry.instance.getActionHandler(actionType);
    if (!handler) throw new Error(`Action "${actionType}" not found in plugin "${plugin.name}"`);

    while (attemptCount <= maxRetries) {
      attemptCount++;
      const attemptStart = Date.now();

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);

        const ctx = this.buildContext(workspaceId, plugin, connection, entry.instance!.createHttpClient, entry.instance!.createCache, controller.signal);

        const result = await handler(ctx, params);

        clearTimeout(timeoutId);

        await db.Plugin.update({ id: pluginId, workspaceId }, {
          runCount: (plugin.runCount || 0) + 1,
          lastRunAt: new Date().toISOString(),
        });

        return {
          success: true,
          data: result,
          duration: Date.now() - attemptStart,
          attemptCount,
        };
      } catch (err: any) {
        const isRetryable = err.message?.includes("timeout") || err.message?.includes("rate limit") || err.message?.includes("5");
        if (attemptCount <= maxRetries && isRetryable) {
          await new Promise((r) => setTimeout(r, retryDelayMs * attemptCount));
          continue;
        }
        return {
          success: false,
          error: { message: err.message, code: err.code, retryable: isRetryable },
          duration: Date.now() - attemptStart,
          attemptCount,
        };
      }
    }

    return {
      success: false,
      error: { message: "Execution failed after all retries", retryable: false },
      duration: Date.now() - startTime,
      attemptCount,
    };
  }

  private buildContext(
    workspaceId: number,
    plugin: any,
    connection: any,
    createHttpClient: (ctx: PluginContext) => any,
    createCache: (ctx: PluginContext) => any,
    signal: AbortSignal,
  ): PluginContext {
    const ctx: PluginContext = {
      workspaceId,
      pluginId: plugin.id,
      pluginName: plugin.name,
      pluginVersion: plugin.version,
      config: (plugin.config as Record<string, unknown>) || {},
      connectionId: connection?.id,
      connection: connection ? {
        ...connection.credentials as Record<string, unknown>,
        accessToken: connection.accessToken,
        apiBaseUrl: connection.apiBaseUrl,
        scopes: connection.scopes,
      } : undefined,
      db,
      log: (msg, level = "info") => {
        console.log(`[plugin:${plugin.name}] ${level}: ${msg}`);
      },
      get http() { return createHttpClient(ctx); },
      get cache() { return createCache(ctx); },
      signal,
    };
    return ctx;
  }
}

export const pluginExecutor = new PluginExecutor();
