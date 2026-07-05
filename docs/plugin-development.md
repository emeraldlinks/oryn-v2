# Oryn Plugin Development Guide

This guide covers building TypeScript plugins using the Oryn Plugin SDK, integrating with the MCP server, and wiring plugins into the AI assistant, automation engine, and marketplace.

---

## Table of Contents

- [Architecture](#architecture)
- [Plugin SDK Overview](#plugin-sdk-overview)
- [Creating a Plugin](#creating-a-plugin)
  - [1. Define the manifest](#1-define-the-manifest)
  - [2. Create the plugin class](#2-create-the-plugin-class)
  - [3. Register actions](#3-register-actions)
  - [4. Register hooks](#4-register-hooks)
  - [5. Register triggers](#5-register-triggers)
  - [6. Register the plugin as internal](#6-register-the-plugin-as-internal)
- [Plugin Lifecycle](#plugin-lifecycle)
- [PluginContext API](#plugincontext-api)
  - [HTTP Client](#http-client)
  - [Cache](#cache)
- [Available Hook Events](#available-hook-events)
- [Automation Triggers](#automation-triggers)
- [AI Assistant Integration](#ai-assistant-integration)
- [MCP Server Integration](#mcp-server-integration)
- [Plugin Connections & Auth](#plugin-connections--auth)
- [Plugin Marketplace](#plugin-marketplace)
- [Best Practices](#best-practices)
- [Reference: Existing Plugins](#reference-existing-plugins)

---

## Architecture

```
┌──────────────────────────────────────────────────────┐
│                    Oryn Core                         │
│  ┌─────────────┐  ┌───────────┐  ┌──────────────┐  │
│  │   AI Engine  │  │Automation │  │  Webhook     │  │
│  │  (actions.ts)│  │ (workflow)│  │  Dispatcher  │  │
│  └──────┬───────┘  └─────┬─────┘  └──────┬───────┘  │
│         │                 │               │           │
├─────────┴─────────────────┴───────────────┴──────────┤
│              Plugin Runtime Layer                     │
│  ┌──────────┐  ┌───────────┐  ┌───────────┐         │
│  │ Registry │  │ Executor  │  │  Loader   │         │
│  │(registry)│  │(executor) │  │ (loader)  │         │
│  └────┬─────┘  └─────┬─────┘  └─────┬─────┘         │
│       │               │               │              │
├───────┴───────────────┴───────────────┴──────────────┤
│              Plugin Instances (TypeScript)           │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────────┐  │
│  │Slack │ │Tele- │ │Stripe│ │Shopify│ │  MCP     │  │
│  │      │ │gram  │ │      │ │       │ │  Server  │  │
│  └──────┘ └──────┘ └──────┘ └──────┘ └──────────┘  │
└──────────────────────────────────────────────────────┘
```

Each plugin is a **TypeScript class** that extends `OrynPlugin` from the Plugin SDK. The class registers action handlers, hook handlers, and trigger handlers at construction time. The `PluginRegistry` singleton loads instances for each workspace, and the `PluginExecutor` runs actions on demand.

---

## Plugin SDK Overview

The SDK lives at `lib/plugin-sdk/` and exports from `@/lib/plugin-sdk`:

| Export | Source | Description |
|--------|--------|-------------|
| `OrynPlugin` | `base.ts` | Abstract base class for all plugins |
| `PluginContext` | `types.ts` | Runtime context passed to every handler |
| `PluginManifest` | `types.ts` | Plugin metadata interface |
| `HookHandler` | `types.ts` | `(ctx, payload) => Promise<any>` |
| `ActionHandler` | `types.ts` | `(ctx, params) => Promise<any>` |
| `HttpClient` | `types.ts` | HTTP client interface (get/post/put/patch/delete) |
| `PluginCache` | `types.ts` | In-memory TTL cache |
| `createHttpClient` | `base.ts` | Factory for HttpClient |
| `createPluginCache` | `base.ts` | Factory for PluginCache |
| `builtinAuthProviders` | `auth.ts` | Built-in OAuth/Basic/API-key providers |
| `getAuthProvider` | `auth.ts` | Lookup an auth provider by type |
| `validateManifest` | `validator.ts` | Validate a manifest object |
| `validateConfig` | `validator.ts` | Validate plugin config against a schema |

---

## Creating a Plugin

Let's build a plugin from scratch. We'll create a Telegram notifier that sends messages when deals are created.

### 1. Define the manifest

Every plugin exports a `manifest` constant:

```ts
// plugins/my-telegram/index.ts
import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

export const manifest: PluginManifest = {
  name: "my-telegram",
  displayName: "My Telegram Notifier",
  version: "1.0.0",
  description: "Sends Telegram messages when deals are created",
  author: "Your Name",
  permissions: ["deals:read", "contacts:read"],
  hooks: ["deal.created"],
  actions: [
    {
      name: "send_message",
      displayName: "Send Telegram Message",
      description: "Send a text message to a Telegram chat",
      inputFields: [
        { name: "chatId", type: "string", label: "Chat ID", required: true, description: "Telegram chat ID" },
        { name: "text", type: "string", label: "Message Text", required: true, description: "Message to send" },
      ],
    },
    {
      name: "send_photo",
      displayName: "Send Photo",
      description: "Send a photo to a Telegram chat",
      paramSchema: {
        type: "object",
        properties: {
          chatId: { type: "string", description: "Telegram chat ID" },
          photoUrl: { type: "string", description: "URL of the image" },
          caption: { type: "string", description: "Optional caption" },
        },
        required: ["chatId", "photoUrl"],
      },
    },
  ],
  triggers: ["schedule:*/15 * * * *"],
};
```

**Manifest fields:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | yes | Unique plugin identifier (must match registration key) |
| `displayName` | string | yes | Human-readable name |
| `version` | string | yes | Semver |
| `description` | string | yes | What the plugin does |
| `author` | string | yes | Plugin author |
| `permissions` | string[] | no | Required permission scopes |
| `hooks` | string[] | no | Hook event names the plugin subscribes to |
| `actions` | ActionDef[] | no | Action definitions (name, displayName, description, inputFields/paramSchema) |
| `triggers` | string[] | no | Trigger types (e.g., `"schedule:*/5 * * * *"`) |

### 2. Create the plugin class

```ts
class MyTelegramPlugin extends OrynPlugin {
  constructor() {
    super(manifest);

    // Register action handlers
    this.registerAction("send_message", async (ctx, params) => {
      const botToken = ctx.connection?.botToken || ctx.config.botToken;
      if (!botToken) throw new Error("Telegram bot token not configured");

      const res = await ctx.http.post(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        {
          chat_id: params.chatId,
          text: params.text,
          parse_mode: "Markdown",
        }
      );
      return res.data;
    });

    this.registerAction("send_photo", async (ctx, params) => {
      const botToken = ctx.connection?.botToken || ctx.config.botToken;
      if (!botToken) throw new Error("Telegram bot token not configured");

      const res = await ctx.http.post(
        `https://api.telegram.org/bot${botToken}/sendPhoto`,
        {
          chat_id: params.chatId,
          photo: params.photoUrl,
          caption: params.caption,
        }
      );
      return res.data;
    });

    // Register hook handlers
    this.registerHook("deal.created", async (ctx, payload) => {
      const chatId = ctx.config.defaultChatId;
      if (!chatId) return; // no default channel configured

      const text = `💰 *New Deal Created*\n${payload.dealName}\nValue: $${payload.amount}`;
      const botToken = ctx.connection?.botToken || ctx.config.botToken;

      await ctx.http.post(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        { chat_id: chatId, text, parse_mode: "Markdown" }
      );
    });
  }

  // Lifecycle hooks (optional)
  async onLoad(ctx: PluginContext): Promise<void> {
    console.log(`[my-telegram] Loaded for workspace ${ctx.workspaceId}`);
  }

  async onUnload(ctx: PluginContext): Promise<void> {
    console.log(`[my-telegram] Unloaded`);
  }
}

export default MyTelegramPlugin;
```

### 3. Register actions

Use `this.registerAction(name, handler)` in the constructor. The handler receives `(ctx: PluginContext, params: Record<string, unknown>)` and returns any value (which is forwarded to the caller).

**From the AI assistant:** The `run_plugin_action` AI action maps `pluginName` + `actionName` to the registered handler. Params are passed as a JSON object.

### 4. Register hooks

Use `this.registerHook(eventName, handler)`. The handler receives `(ctx: PluginContext, payload: any)`.

Hooks fire when core events happen (see [Available Hook Events](#available-hook-events)). The hook system iterates all loaded plugins and calls their registered hook handlers.

### 5. Register triggers

Add trigger type strings in `manifest.triggers`. Currently supported:

| Trigger type | Format | Description |
|-------------|--------|-------------|
| `schedule` | `schedule:*/5 * * * *` | Cron-based polling |

Trigger handlers are registered with `registerTrigger(name, handler)` and receive `(ctx, payload?)`. The scheduler in `lib/plugin-system/scheduler.ts` manages cron evaluations.

### 6. Register the plugin as internal

In `lib/plugin-system/loader.ts`, add:

```ts
registerInternalPlugin("my-telegram", () => import("@/plugins/my-telegram/index"));
```

The key `"my-telegram"` **must** match `manifest.name`. The plugin is then available to `loadInternalPlugins()`, `loadAllWorkspacePlugins()`, and `ensurePluginLoaded()`.

---

## Plugin Lifecycle

```
register(name, classDef)          registerInternalPlugin / manual call
         │
    load(name, context)           registry.load() ─→ new PluginClass() → onLoad(ctx)
         │
     [loaded = true]              Plugin is active, hooks/actions/triggers available
         │
    executeAction(...)            PluginExecutor routes action calls
    executeHook(...)              PluginRegistry routes hook events
         │
    unload(name)                  Calls onUnload(ctx), sets loaded = false
         │
    uninstall(name, context)      Calls onUninstall(ctx), removes from registry
```

During `load()`:
1. The plugin class is instantiated: `new PluginClass()`
2. The constructor runs, registering all handlers
3. `onLoad(ctx)` is called (if defined)
4. `loaded` is set to `true`

---

## PluginContext API

Every handler receives a `PluginContext`:

```ts
interface PluginContext {
  workspaceId: number;
  pluginId: number;
  pluginName: string;
  pluginVersion: string;
  config: Record<string, unknown>;        // Plugin config from DB
  connectionId?: number;                   // Active connection ID (if any)
  connection?: Record<string, unknown>;    // Connection credentials
  db: any;                                 // SlintORM database instance
  log: (msg: string, level?: "info" | "warn" | "error" | "debug") => void;
  http: HttpClient;                        // Pre-configured HTTP client
  cache: PluginCache;                      // In-memory TTL cache
  signal?: AbortSignal;                    // Abort signal for timeouts
}
```

### HTTP Client

The `ctx.http` object provides typed HTTP methods:

```ts
interface HttpClient {
  get<T = unknown>(url: string, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
  post<T = unknown>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
  put<T = unknown>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
  patch<T = unknown>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
  delete<T = unknown>(url: string, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
}
```

Options include `headers`, `timeout`, `params` (query string), `auth`, and `retry`:

```ts
const res = await ctx.http.get("https://api.example.com/data", {
  headers: { "X-Custom": "value" },
  params: { page: 1, limit: 50 },
  auth: { type: "bearer_token", credentials: { token } },
  timeout: 15000,
  retry: { maxRetries: 2, delayMs: 1000 },
});
```

The auth system reads automatically from `ctx.connection` when using auth types (`apikey`, `bearer_token`, `basic_auth`).

### Cache

In-memory cache scoped to the plugin + workspace:

```ts
interface PluginCache {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlMs?: number): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
}
```

---

## Available Hook Events

Hooks are fired by `triggerAutomation()` in `lib/plugin-system/trigger.ts`. The same function also evaluates workspace workflow automations — hooks fire first, then workflow rules.

| Event | Trigger | Payload |
|-------|---------|---------|
| `contact.created` | New contact created | `{ contactId, name, email, ... }` |
| `contact.updated` | Contact updated | `{ contactId, changes, ... }` |
| `deal.created` | New deal created | `{ dealId, dealName, amount, stage, ... }` |
| `deal.updated` | Deal updated | `{ dealId, changes, ... }` |
| `deal.stage_changed` | Deal moved to new stage | `{ dealId, from, to }` |
| `invoice.created` | Invoice generated | `{ invoiceId, contactId, total, ... }` |
| `invoice.paid` | Invoice marked paid | `{ invoiceId, paidAt, amount }` |
| `invoice.overdue` | Invoice overdue | `{ invoiceId, dueDate, amount }` |
| `ticket.created` | Support ticket opened | `{ ticketId, subject, contactId, ... }` |
| `ticket.updated` | Ticket status/priority changed | `{ ticketId, changes, ... }` |
| `task.created` | Project task added | `{ taskId, projectId, title, ... }` |
| `task.completed` | Task marked done | `{ taskId, completedAt }` |
| `project.created` | New project created | `{ projectId, name, ... }` |
| `project.updated` | Project details changed | `{ projectId, changes }` |
| `order.created` | New order placed | `{ orderId, contactId, total, ... }` |
| `order.fulfilled` | Order shipped/fulfilled | `{ orderId, fulfilledAt }` |
| `whatsapp:message_received` | Incoming WhatsApp message | `{ from, text, media?, ... }` |
| `email.sent` | Email sent from workspace | `{ to, subject, templateId? }` |

To fire a custom hook event from anywhere in the app:

```ts
import { triggerAutomation } from "@/lib/plugin-system/trigger";

await triggerAutomation("contact.created", { contactId: 1, name: "John" }, workspaceId);
```

---

## Automation Triggers

The automation engine in `lib/automations.ts` evaluates workspace `Workflow` records when events occur. Each workflow has:

- **Event type**: The trigger event (e.g., `"contact.created"`)
- **Conditions**: Optional filters (eq, neq, contains, starts_with, gt, lt)
- **Actions**: One of `create_activity`, `update_field`, `notify_user`, `create_deal`, `webhook`

Workflow actions execute **after** plugin hooks, via `evaluateWorkflowTriggers()`.

---

## AI Assistant Integration

Plugins are automatically available to the AI assistant if:

1. The plugin is installed (has a `Plugin` DB record with `status = "active"`)
2. The plugin is registered via `registerInternalPlugin()` in `loader.ts`
3. Actions are registered with `registerAction()` in the plugin constructor

The AI action `list_plugin_actions` discovers all available actions. The AI action `run_plugin_action` executes them.

The handler in `lib/ai/actions.ts`:
1. Looks up the plugin DB record
2. Calls `ensurePluginLoaded()` to load the plugin if not already loaded
3. Finds the action handler
4. Auto-discovers the first active `PluginConnection` if none is specified
5. Executes via `PluginExecutor.execute()` with retry support
6. Returns `{ success, data, duration }`

**No additional configuration needed.** The AI uses the action definitions from `manifest.actions` to understand what parameters each action needs.

---

## MCP Server Integration

The MCP server at `app/api/mcp/route.ts` uses SSE transport + JSON-RPC to expose workspace data to MCP clients (Claude Desktop, Cursor, Cline, etc.).

### How it works

```
MCP Client ──SSE──→ /api/mcp        ← Oryn MCP Plugin
                    POST /api/mcp    → JSON-RPC requests
```

The MCP plugin (`plugins/mcp/index.ts`) registers 13 actions as tools:

| Tool | Description |
|------|-------------|
| `search_contacts` | Search contacts by name/email/phone |
| `get_contact` | Get contact by ID |
| `create_contact` | Create a new contact |
| `search_deals` | Search deals by name/stage/amount |
| `get_deal` | Get deal by ID |
| `create_deal` | Create a new deal |
| `search_tickets` | Search tickets by subject/status |
| `get_ticket` | Get ticket by ID |
| `search_projects` | Search projects by name/status |
| `get_project` | Get project by ID |
| `search_tasks` | Search project tasks |
| `search_invoices` | Search invoices by status/date |
| `get_workspace_stats` | Get workspace summary statistics |

### Connecting from MCP clients

**Claude Desktop** (`claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "oryn": {
      "url": "https://your-oryn-instance.com/api/mcp"
    }
  }
}
```

**Cursor**: Settings → MCP → Add Server → URL: `https://your-oryn-instance.com/api/mcp`

**Cline**: `MCP Servers` config → Add new → URL

Authentication is handled via NextAuth.js session cookies. The MCP endpoint verifies the JWT and resolves the workspace ID from the session.

### Adding your own MCP tools

To add a new tool, register an action in the MCP plugin's constructor in `plugins/mcp/index.ts`. The MCP server handler in `app/api/mcp/route.ts` maps plugin actions to MCP tools automatically.

---

## Plugin Connections & Auth

Plugins use `PluginConnection` records to store OAuth tokens, API keys, and other credentials.

### Connection model fields

```ts
interface PluginConnection {
  id: number;
  workspaceId: number;
  pluginId: number;
  name: string;
  authType: "oauth2" | "apikey" | "bearer_token" | "basic_auth";
  credentials: Record<string, unknown>;  // Provider-specific auth data
  accessToken?: string;
  refreshToken?: string;
  tokenExpiresAt?: string;
  apiBaseUrl?: string;
  scopes?: string[];
  active: boolean;
}
```

### In a plugin action handler, read credentials from `ctx.connection`:

```ts
this.registerAction("fetch_data", async (ctx, params) => {
  const token = ctx.connection?.accessToken;
  const baseUrl = ctx.connection?.apiBaseUrl || "https://api.example.com";

  const res = await ctx.http.get(`${baseUrl}/data`, {
    auth: { type: "bearer_token", credentials: { token } },
  });
  return res.data;
});
```

Or from `ctx.config` if the plugin uses a workspace-level config (set via the Plugins admin page):

```ts
const apiKey = ctx.config.apiKey || ctx.connection?.apiKey;
```

---

## Plugin Marketplace

The marketplace at `/api/admin/marketplace` serves a curated catalog of plugins. Marketplace items are created statically in the marketplace page or via the API. The marketplace admin page at `app/admin/marketplace/page.tsx` provides:

- Search by name/tag
- Category filters
- One-click install
- Installed-state tracking

### Marketplace item structure

```ts
interface MarketplaceItem {
  id: number;
  name: string;
  displayName: string;
  description: string;
  version: string;
  author: string;
  publisher: string;
  iconUrl?: string;
  categories: string[];
  tags: string[];
  price: number;          // 0 = free
  config: {
    homepage?: string;
    repository?: string;
    license?: string;
    readme?: string;
  };
}
```

### Install flow

1. User clicks "Install" on a marketplace item
2. `POST /api/admin/marketplace/{id}/install` creates a `Plugin` DB record
3. The plugin is now visible in Admin → Plugins
4. The admin toggles it active and configures it

### Publish a plugin to marketplace

Plugins intended for the marketplace should:
1. Be TypeScript-based with an `OrynPlugin` subclass
2. Be registered with `registerInternalPlugin()` for the runtime to find
3. Include a manifest with `actions`, `hooks`, and `permissions`
4. Handle `onInstall()` and `onUninstall()` if they create DB resources

---

## Best Practices

| Practice | Why |
|----------|-----|
| Match `manifest.name` with the `registerInternalPlugin` key | Prevents load failures |
| Use `inputFields` OR `paramSchema` (JSON Schema) for action params | Both are supported by the AI `list_plugin_actions` |
| Always guard optional config/connection access: `ctx.config.apiKey ?? ""` | Prevents runtime crashes on missing config |
| Use `ctx.http` instead of raw `fetch` | Gets auth injection, retry, timeout, and error handling for free |
| Use `ctx.cache` for repeated lookups | Avoids redundant API calls within a request |
| Always `try/catch` in hook handlers | A failing hook should not crash other hooks |
| Run `npm run typecheck` before testing | Catches type errors early |
| Test with `list_plugin_actions` first | Confirms the AI can discover the plugin |

---

## Reference: Existing Plugins

| Plugin | File | Actions | Hooks | Auth |
|--------|------|---------|-------|------|
| **sample** | `plugins/sample/` | `hello`, `count_contacts` | — | — |
| **slack** | `plugins/slack/` | `send_message` | `ticket.created`, `invoice.paid`, `contact.created` | `bearer_token` (webhook URL) |
| **telegram** | `plugins/telegram/` | `send_message` | — | `bearer_token` (bot token) |
| **github** | `plugins/github/` | `create_issue`, `list_issues`, `get_repo` | — | `bearer_token` |
| **stripe** | `plugins/stripe/` | `list_customers`, `list_invoices`, `create_payment_link` | — | `bearer_token` |
| **sendgrid** | `plugins/sendgrid/` | `send_email` | — | `apikey` |
| **calendly** | `plugins/calendly/` | `list_events`, `get_user` | — | `bearer_token` |
| **shopify** | `plugins/shopify/` | `list_products`, `list_orders`, `get_product` | — | `bearer_token` (admin token) |
| **google-workspace** | `plugins/google-workspace/` | `list_users`, `get_user`, `list_groups` | — | `bearer_token` (service account) |
| **mcp** | `plugins/mcp/` | 13 tools (contacts/deals/tickets/projects/invoices) | — | session cookie |

Use these as reference implementations. Each follows the same pattern:
1. Export `manifest`
2. Export default class extending `OrynPlugin`
3. Register actions/hooks in constructor
4. Handle config/connection in handlers
5. Register in `loader.ts`

---

## Quick Reference: File Locations

| Purpose | Path |
|---------|------|
| Plugin SDK | `lib/plugin-sdk/` |
| Plugin system runtime | `lib/plugin-system/` |
| Plugin executor | `lib/plugin-system/executor.ts` |
| Plugin registry | `lib/plugin-system/registry.ts` |
| Plugin loader | `lib/plugin-system/loader.ts` |
| Automation triggers | `lib/plugin-system/trigger.ts` |
| Workflow engine | `lib/plugin-system/workflow.ts` |
| Plugin connections/auth | `lib/plugin-system/auth-manager.ts` |
| Rate limiter | `lib/plugin-system/rate-limiter.ts` |
| Scheduler | `lib/plugin-system/scheduler.ts` |
| Model merger | `lib/plugin-system/model-merger.ts` |
| Webhook dispatcher | `lib/plugin-system/webhook-dispatcher.ts` |
| AI action handlers | `lib/ai/actions.ts` |
| Automation evaluator | `lib/automations.ts` |
| Sample plugin | `plugins/sample/` |
| Slack plugin | `plugins/slack/` |
| Telegram plugin | `plugins/telegram/` |
| GitHub plugin | `plugins/github/` |
| Stripe plugin | `plugins/stripe/` |
| SendGrid plugin | `plugins/sendgrid/` |
| Calendly plugin | `plugins/calendly/` |
| Shopify plugin | `plugins/shopify/` |
| Google Workspace plugin | `plugins/google-workspace/` |
| MCP server plugin | `plugins/mcp/` |
| MCP API route | `app/api/mcp/route.ts` |
| Plugin API routes | `app/api/admin/plugins/` |
| Marketplace API routes | `app/api/admin/marketplace/` |
| Admin plugins page | `app/admin/plugins/` |
| Admin marketplace page | `app/admin/marketplace/` |
| Plugin models | `models/plugin*.ts` |
| Model registration | `models/register.ts` |
