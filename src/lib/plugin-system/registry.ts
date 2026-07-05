import type { OrynPlugin } from "@/lib/plugin-sdk/base";
import type { PluginContext, HookHandler, ActionHandler } from "@/lib/plugin-sdk/types";
import { db } from "@/lib/db";

interface PluginInstance {
  classDef: typeof OrynPlugin;
  instance: OrynPlugin | null;
  context: PluginContext | null;
  loaded: boolean;
  error?: string;
}

class PluginRegistry {
  private plugins = new Map<string, PluginInstance>();

  register(name: string, pluginClass: typeof OrynPlugin): void {
    if (this.plugins.has(name)) {
      throw new Error(`Plugin "${name}" is already registered`);
    }
    this.plugins.set(name, { classDef: pluginClass, instance: null, context: null, loaded: false });
  }

  get(name: string): PluginInstance | undefined {
    return this.plugins.get(name);
  }

  getAll(): [string, PluginInstance][] {
    return [...this.plugins.entries()];
  }

  getLoaded(): [string, PluginInstance][] {
    return this.getAll().filter(([, p]) => p.loaded);
  }

  async load(name: string, context: PluginContext): Promise<void> {
    const entry = this.plugins.get(name);
    if (!entry) throw new Error(`Plugin "${name}" not found`);
    if (entry.loaded) return;

    try {
      entry.instance = new (entry.classDef as any)() as OrynPlugin;
      entry.context = context;

      if (entry.instance.onLoad) {
        await entry.instance.onLoad(context);
      }

      entry.loaded = true;
      entry.error = undefined;
    } catch (err: any) {
      entry.error = err.message;
      entry.loaded = false;
      throw err;
    }
  }

  async unload(name: string): Promise<void> {
    const entry = this.plugins.get(name);
    if (!entry || !entry.loaded) return;

    try {
      if (entry.instance?.onUnload && entry.context) {
        await entry.instance.onUnload(entry.context);
      }
    } finally {
      entry.instance = null;
      entry.context = null;
      entry.loaded = false;
    }
  }

  async install(name: string, context: PluginContext): Promise<void> {
    const entry = this.plugins.get(name);
    if (!entry) throw new Error(`Plugin "${name}" not found`);

    // Create temp instance for install hook
    const instance = new (entry.classDef as any)() as OrynPlugin;
    if (instance.onInstall) {
      await instance.onInstall(context);
    }
  }

  async uninstall(name: string, context: PluginContext): Promise<void> {
    const entry = this.plugins.get(name);
    if (!entry) throw new Error(`Plugin "${name}" not found`);

    if (entry.loaded) {
      await this.unload(name);
    }

    const instance = new (entry.classDef as any)() as OrynPlugin;
    if (instance.onUninstall) {
      await instance.onUninstall(context);
    }
  }

  getHookHandler(name: string, hook: string): HookHandler | undefined {
    const entry = this.plugins.get(name);
    if (!entry?.loaded || !entry.instance) return undefined;
    return entry.instance.getHookHandler(hook);
  }

  getActionHandler(name: string, action: string): ActionHandler | undefined {
    const entry = this.plugins.get(name);
    if (!entry?.loaded || !entry.instance) return undefined;
    return entry.instance.getActionHandler(action);
  }

  async executeHook(hook: string, payload: any, workspaceId: number): Promise<any[]> {
    const results: any[] = [];
    for (const [name, entry] of this.getLoaded()) {
      if (!entry.instance || !entry.context) continue;
      if (entry.context.workspaceId !== workspaceId) continue;
      const handler = entry.instance.getHookHandler(hook);
      if (handler) {
        try {
          const result = await handler(entry.context, payload);
          results.push({ plugin: name, result });
        } catch (err: any) {
          results.push({ plugin: name, error: err.message });
        }
      }
    }
    return results;
  }

  async executeAction(name: string, action: string, params: any): Promise<any> {
    const entry = this.plugins.get(name);
    if (!entry?.loaded || !entry.instance || !entry.context) {
      throw new Error(`Plugin "${name}" is not loaded`);
    }
    const handler = entry.instance.getActionHandler(action);
    if (!handler) throw new Error(`Action "${action}" not found in plugin "${name}"`);
    return handler(entry.context, params);
  }

  async getWebhooksByEvent(workspaceId: number, event: string): Promise<any[]> {
    const webhooks = await db.PluginWebhook.query()
      .where("workspaceId", "=", workspaceId)
      .where("triggerType", "=", event)
      .where("status", "=", "active")
      .get();
    return webhooks.map((wh: any) => ({
      id: wh.id,
      name: wh.triggerType,
      pluginId: wh.pluginId,
      config: {
        url: wh.webhookUrl,
        headers: wh.headers || {},
        retryCount: wh.config?.retryCount ?? 3,
      },
    }));
  }

  async getWidgets(workspaceId: number): Promise<any[]> {
    const plugins = await db.Plugin.query()
      .where("workspaceId", "=", workspaceId)
      .where("status", "=", "active")
      .get();
    const widgets: any[] = [];
    for (const plugin of plugins) {
      const entry = this.plugins.get(plugin.name);
      if (entry?.instance && typeof (entry.instance as any).getWidgets === "function") {
        const pw = (entry.instance as any).getWidgets(workspaceId);
        if (pw) widgets.push(...pw);
      }
    }
    return widgets;
  }

  async getModels(workspaceId: number): Promise<any[]> {
    const plugins = await db.Plugin.query()
      .where("workspaceId", "=", workspaceId)
      .where("status", "=", "active")
      .get();
    const models: any[] = [];
    for (const plugin of plugins) {
      const entry = this.plugins.get(plugin.name);
      if (entry?.instance && typeof (entry.instance as any).getModelExtensions === "function") {
        const exts = (entry.instance as any).getModelExtensions();
        if (exts) models.push(...exts);
      }
    }
    return models;
  }
}

export const pluginRegistry = new PluginRegistry();
