import { pluginRegistry } from "./registry";
import { db } from "@/lib/db";
import { createHttpClient, createPluginCache } from "@/lib/plugin-sdk/base";
import type { PluginContext } from "@/lib/plugin-sdk/types";

interface InternalPluginModule {
  default: new () => import("@/lib/plugin-sdk/base").OrynPlugin;
  manifest: import("@/lib/plugin-sdk/types").PluginManifest;
}

const internalPlugins = new Map<string, () => Promise<InternalPluginModule>>();

export function registerInternalPlugin(
  name: string,
  loader: () => Promise<InternalPluginModule>
): void {
  internalPlugins.set(name, loader);
}

// Register all internal plugins
registerInternalPlugin("sample", () => import("@/plugins/sample/index"));
registerInternalPlugin("slack", () => import("@/plugins/slack/index"));
registerInternalPlugin("mcp", () => import("@/plugins/mcp/index"));
registerInternalPlugin("telegram", () => import("@/plugins/telegram/index"));
registerInternalPlugin("github", () => import("@/plugins/github/index"));
registerInternalPlugin("stripe", () => import("@/plugins/stripe/index"));
registerInternalPlugin("sendgrid", () => import("@/plugins/sendgrid/index"));
registerInternalPlugin("calendly", () => import("@/plugins/calendly/index"));
registerInternalPlugin("shopify", () => import("@/plugins/shopify/index"));
registerInternalPlugin("google-workspace", () => import("@/plugins/google-workspace/index"));

async function loadPluginConfig(name: string, workspaceId: number): Promise<Record<string, unknown>> {
  try {
    const plugin = await db.Plugin.query()
      .where("workspaceId", "=", workspaceId)
      .where("name", "=", name)
      .first();
    return (plugin?.config as Record<string, unknown>) || {};
  } catch {
    return {};
  }
}

export async function loadInternalPlugins(workspaceId: number): Promise<string[]> {
  const loaded: string[] = [];

  for (const [name, loader] of internalPlugins) {
    try {
      const mod = await loader();
      const config = await loadPluginConfig(name, workspaceId);

      pluginRegistry.register(name, mod.default);

      const context: PluginContext = {
        workspaceId,
        pluginId: 0,
        pluginName: name,
        pluginVersion: mod.manifest.version,
        config,
        db,
        log: (msg, level = "info") => {
          console.log(`[plugin:${name}] ${level}: ${msg}`);
        },
        get http() { return createHttpClient(this); },
        get cache() { return createPluginCache(this); },
      };

      await pluginRegistry.load(name, context);
      loaded.push(name);
    } catch (err: any) {
      console.error(`[plugin-loader] Failed to load "${name}":`, err.message);
    }
  }

  return loaded;
}

export async function loadAllWorkspacePlugins(workspaceId: number): Promise<void> {
  const activePlugins = await db.Plugin.query()
    .where("workspaceId", "=", workspaceId)
    .where("status", "=", "active")
    .get();

  for (const plugin of activePlugins) {
    try {
      const context: PluginContext = {
        workspaceId,
        pluginId: plugin.id!,
        pluginName: plugin.name,
        pluginVersion: plugin.version,
        config: (plugin.config as Record<string, unknown>) || {},
        db,
        log: (msg, level = "info") => {
          console.log(`[plugin:${plugin.name}] ${level}: ${msg}`);
        },
        get http() { return createHttpClient(this); },
        get cache() { return createPluginCache(this); },
      };
      await pluginRegistry.load(plugin.name, context);
    } catch (err: any) {
      console.error(`[plugin-loader] Failed to load workspace plugin "${plugin.name}":`, err.message);
    }
  }
}

export { pluginRegistry };

export async function ensurePluginLoaded(
  pluginName: string,
  workspaceId: number
): Promise<boolean> {
  const existing = pluginRegistry.get(pluginName);
  if (existing?.loaded) return true;

  const internalLoader = internalPlugins.get(pluginName);
  if (internalLoader) {
    try {
      const mod = await internalLoader();
      const config = await loadPluginConfig(pluginName, workspaceId);

      if (!pluginRegistry.get(pluginName)) {
        pluginRegistry.register(pluginName, mod.default);
      }

      const pluginRecord = await db.Plugin.query()
        .where("workspaceId", "=", workspaceId)
        .where("name", "=", pluginName)
        .first();

      const context: PluginContext = {
        workspaceId,
        pluginId: pluginRecord?.id ?? 0,
        pluginName,
        pluginVersion: mod.manifest.version,
        config,
        db,
        log: (msg, level = "info") => {
          console.log(`[plugin:${pluginName}] ${level}: ${msg}`);
        },
        get http() { return createHttpClient(this); },
        get cache() { return createPluginCache(this); },
      };

      await pluginRegistry.load(pluginName, context);
      return true;
    } catch (err: any) {
      console.error(`[plugin-loader] Failed to load "${pluginName}":`, err.message);
      return false;
    }
  }

  const pluginRecord = await db.Plugin.query()
    .where("workspaceId", "=", workspaceId)
    .where("name", "=", pluginName)
    .first();
  if (pluginRecord && pluginRecord.status === "active") {
    const reg = pluginRegistry.get(pluginName);
    if (!reg) {
      console.error(`[plugin-loader] Plugin "${pluginName}" has a DB record but no class registered. Install the plugin from marketplace first.`);
      return false;
    }
    const context: PluginContext = {
      workspaceId,
      pluginId: pluginRecord.id!,
      pluginName: pluginRecord.name,
      pluginVersion: pluginRecord.version,
      config: (pluginRecord.config as Record<string, unknown>) || {},
      db,
      log: (msg, level = "info") => {
        console.log(`[plugin:${pluginRecord.name}] ${level}: ${msg}`);
      },
      get http() { return createHttpClient(this); },
      get cache() { return createPluginCache(this); },
    };
    try {
      await pluginRegistry.load(pluginName, context);
      return true;
    } catch (err: any) {
      console.error(`[plugin-loader] Failed to load workspace plugin "${pluginName}":`, err.message);
      return false;
    }
  }

  return false;
}
