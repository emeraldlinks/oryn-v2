import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

const CALENDLY_API = "https://api.calendly.com";

export const manifest: PluginManifest = {
  name: "calendly",
  displayName: "Calendly",
  version: "1.0.0",
  description: "Sync appointments, create scheduling links, and automate meeting workflows. Automatically log meetings from scheduled events.",
  author: "Oryn",
  permissions: ["contacts:read", "settings:read", "settings:write"],
  actions: [
    {
      name: "get_scheduled_events",
      displayName: "Get Scheduled Events",
      description: "Get upcoming scheduled events from Calendly",
      inputFields: [
        { key: "userUri", label: "User URI", type: "text", required: true, placeholder: "https://api.calendly.com/users/xxxxx" },
        { key: "count", label: "Count", type: "text", required: false, placeholder: "20" },
      ],
    },
    {
      name: "create_scheduling_link",
      displayName: "Create Scheduling Link",
      description: "Create a one-off scheduling link for a specific event type",
      inputFields: [
        { key: "eventTypeUri", label: "Event Type URI", type: "text", required: true, placeholder: "https://api.calendly.com/event_types/xxxxx" },
        { key: "ownerUri", label: "Owner URI", type: "text", required: true, placeholder: "https://api.calendly.com/users/xxxxx" },
        { key: "maxEventCount", label: "Max Bookings", type: "text", required: false, placeholder: "1" },
      ],
    },
  ],
  triggers: [],
  auth: [{
    type: "bearer_token",
    label: "Personal Access Token",
    description: "Your Calendly Personal Access Token",
    fields: [{ key: "token", label: "Token", type: "password", required: true, placeholder: "https://api.calendly.com/users/xxxxx" }],
  }],
};

export default class CalendlyPlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("Calendly plugin loaded", "info");

    this.registerAction("get_scheduled_events", async (ctx, params) => {
      const count = params.count || 20;
      const res = await ctx.http.get(
        `${CALENDLY_API}/scheduled_events?user=${params.userUri}&count=${count}&status=active`,
        { headers: { "Content-Type": "application/json" } }
      );
      if (!res.ok) throw new Error(`Calendly API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return {
        events: (d.collection || []).map((e: any) => ({
          uri: e.uri,
          name: e.name,
          status: e.status,
          startTime: e.start_time,
          endTime: e.end_time,
          invitees: e.event_memberships?.length || 0,
        })),
      };
    });

    this.registerAction("create_scheduling_link", async (ctx, params) => {
      const body = {
        max_event_count: params.maxEventCount ? Number(params.maxEventCount) : 1,
        owner: params.ownerUri,
        owner_type: "EventType",
      };
      const res = await ctx.http.post(
        `${CALENDLY_API}/scheduling_links?event_type=${params.eventTypeUri}`,
        body,
        { headers: { "Content-Type": "application/json" } }
      );
      if (!res.ok) throw new Error(`Calendly API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { link: d.booking_url, owner: d.owner, state: d.state };
    });
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("Calendly plugin installed. Configure your Personal Access Token in connection settings, then use scheduling actions in your flows.", "info");
  }

  async onUnload(_context: PluginContext): Promise<void> {
  }
}
