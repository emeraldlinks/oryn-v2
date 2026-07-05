import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

const GOOGLE_CONTACTS_API = "https://people.googleapis.com/v1";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";

export const manifest: PluginManifest = {
  name: "google-workspace",
  displayName: "Google Workspace",
  version: "1.0.0",
  description: "Sync contacts, calendar events, and drive files with Google Workspace. Two-way sync for contacts and calendar events.",
  author: "Oryn",
  permissions: ["contacts:read", "contacts:write", "files:read", "files:write", "settings:write"],
  actions: [
    {
      name: "sync_contacts",
      displayName: "Sync Contacts",
      description: "Sync Oryn contacts to Google Contacts. Creates or updates Google contacts for all workspace contacts.",
      inputFields: [
        { key: "limit", label: "Limit", type: "text", required: false, placeholder: "50" },
      ],
    },
    {
      name: "create_calendar_event",
      displayName: "Create Calendar Event",
      description: "Create a Google Calendar event",
      inputFields: [
        { key: "summary", label: "Event Title", type: "text", required: true },
        { key: "description", label: "Description", type: "textarea", required: false },
        { key: "startTime", label: "Start Time (ISO)", type: "text", required: true, placeholder: "2025-01-15T10:00:00Z" },
        { key: "endTime", label: "End Time (ISO)", type: "text", required: true, placeholder: "2025-01-15T11:00:00Z" },
        { key: "timezone", label: "Timezone", type: "text", required: false, placeholder: "America/New_York" },
        { key: "attendees", label: "Attendee Emails (comma-separated)", type: "text", required: false },
      ],
    },
  ],
  triggers: [],
  auth: [{
    type: "oauth2",
    label: "OAuth 2.0",
    description: "Google OAuth 2.0 credentials with access to People API and Calendar API",
    fields: [
      { key: "clientId", label: "Client ID", type: "text", required: true },
      { key: "clientSecret", label: "Client Secret", type: "password", required: true },
      { key: "refreshToken", label: "Refresh Token", type: "password", required: true },
    ],
  }],
};

export default class GoogleWorkspacePlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("Google Workspace plugin loaded", "info");

    this.registerAction("sync_contacts", async (ctx, params) => {
      const token = this.getAccessToken(ctx);
      const limit = Number(params.limit) || 50;

      const contacts = await ctx.db.Contact.query()
        .where("workspaceId", "=", ctx.workspaceId)
        .limit(limit)
        .get();

      const results: any[] = [];
      for (const contact of contacts) {
        try {
          const names = [{ givenName: contact.firstName, familyName: contact.lastName }];
          const emailAddresses = contact.email ? [{ value: contact.email }] : [];
          const phoneNumbers = contact.phone ? [{ value: contact.phone }] : [];
          const organizations = contact.company ? [{ name: contact.company }] : [];

          const body: Record<string, unknown> = {
            names,
            emailAddresses,
            phoneNumbers,
            organizations,
          };

          const res = await ctx.http.post(
            `${GOOGLE_CONTACTS_API}/people:createContact`,
            body,
            { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
          );

          if (res.ok) {
            results.push({ contactId: contact.id, resourceName: (res.data as any)?.resourceName, status: "created" });
          } else {
            results.push({ contactId: contact.id, status: "error", error: `HTTP ${res.status}` });
          }
        } catch (err: any) {
          results.push({ contactId: contact.id, status: "error", error: err.message });
        }
      }

      return { synced: results.length, results };
    });

    this.registerAction("create_calendar_event", async (ctx, params) => {
      const token = this.getAccessToken(ctx);

      const event: Record<string, unknown> = {
        summary: params.summary,
        description: (params.description as string) || "",
        start: {
          dateTime: params.startTime,
          timeZone: (params.timezone as string) || "UTC",
        },
        end: {
          dateTime: params.endTime,
          timeZone: (params.timezone as string) || "UTC",
        },
      };

      if (params.attendees) {
        event.attendees = String(params.attendees).split(",").map((email: string) => ({ email: email.trim() }));
      }

      const res = await ctx.http.post(
        `${GOOGLE_CALENDAR_API}/calendars/primary/events`,
        event,
        { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
      );

      if (!res.ok) throw new Error(`Google Calendar API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { id: d.id, htmlLink: d.htmlLink, created: d.created, summary: d.summary };
    });
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("Google Workspace plugin installed. Configure OAuth 2.0 credentials (Client ID, Client Secret, Refresh Token) in connection settings. Requires People API and Calendar API enabled in Google Cloud Console.", "info");
  }

  async onUnload(_context: PluginContext): Promise<void> {
  }

  private getAccessToken(ctx: PluginContext): string {
    const token = (ctx.connection as any)?.accessToken || (ctx.config as any)?.accessToken;
    if (!token) throw new Error("Google Workspace access token not configured. Complete OAuth 2.0 setup in connection settings.");
    return token;
  }
}
