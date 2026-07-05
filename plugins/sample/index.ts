import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

export const manifest: PluginManifest = {
  name: "sample",
  displayName: "Sample Plugin",
  version: "1.0.0",
  description: "Example plugin showing how to use hooks, actions, and triggers",
  author: "Oryn",
  permissions: ["contacts:read", "messages:read"],
  hooks: [],
  actions: [
    {
      name: "hello",
      displayName: "Hello World",
      description: "Returns a greeting message",
      paramSchema: {
        type: "object",
        properties: { name: { type: "string", description: "Your name" } },
        required: ["name"],
      },
    },
    {
      name: "count_contacts",
      displayName: "Count Contacts",
      description: "Count contacts in the workspace",
      paramSchema: {},
    },
  ],
  triggers: [],
  configSchema: {
    type: "object",
    properties: {
      greeting: { type: "string", description: "Custom greeting prefix" },
    },
  },
};

export default class SamplePlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("Sample plugin loaded", "info");

    this.registerAction("hello", async (ctx, params) => {
      const greeting = (ctx.config.greeting as string) || "Hello";
      return { message: `${greeting}, ${params.name}!` };
    });

    this.registerAction("count_contacts", async (ctx) => {
      const count = await ctx.db.Contact.query()
        .where("workspaceId", "=", ctx.workspaceId)
        .count();
      return { count };
    });
  }

  async onUnload(_context: PluginContext): Promise<void> {
    // Cleanup
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("Sample plugin installed — try running the 'hello' action!", "info");
  }

  async onUninstall(context: PluginContext): Promise<void> {
    context.log("Sample plugin uninstalled", "info");
  }
}
