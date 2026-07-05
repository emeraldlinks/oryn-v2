import type { OrynPlugin } from "./base";

// ─── Manifest ───

export interface PluginManifest {
  name: string;
  displayName: string;
  version: string;
  description?: string;
  author?: string;
  repositoryUrl?: string;
  iconUrl?: string;
  categories?: string[];
  minOrynVersion?: string;
  maxOrynVersion?: string;
  permissions?: PluginPermission[];
  auth?: PluginAuthDeclaration[];
  triggers?: PluginTriggerDeclaration[];
  actions?: PluginActionDeclaration[];
  hooks?: PluginHookDeclaration[];
  configSchema?: Record<string, unknown>;
  dependencies?: string[];
  homepage?: string;
  documentation?: string;
  license?: string;
  tags?: string[];
}

export type PluginPermission =
  | "contacts:read" | "contacts:write"
  | "messages:read" | "messages:write"
  | "invoices:read" | "invoices:write"
  | "tickets:read" | "tickets:write"
  | "projects:read" | "projects:write"
  | "tasks:read" | "tasks:write"
  | "files:read" | "files:write"
  | "inventory:read" | "inventory:write"
  | "staff:read" | "staff:write"
  | "ai:execute"
  | "webhook:receive" | "webhook:send"
  | "settings:read" | "settings:write"
  | "users:read" | "users:write"
  | "automation:execute"
  | "network:outbound"
  | "storage:read" | "storage:write";

// ─── Auth ───

export interface PluginAuthDeclaration {
  type: "oauth2" | "apikey" | "basic_auth" | "digest_auth" | "bearer_token" | "custom";
  label: string;
  description?: string;
  config?: {
    authorizationUrl?: string;
    tokenUrl?: string;
    refreshUrl?: string;
    scopes?: { name: string; description: string }[];
    clientIdLabel?: string;
    extraParams?: Record<string, string>;
    customAuthHandler?: string;
  };
  fields?: AuthField[];
}

export interface AuthField {
  key: string;
  label: string;
  type: "text" | "password" | "url" | "select" | "textarea" | "toggle";
  required: boolean;
  placeholder?: string;
  secret?: boolean;
  options?: { label: string; value: string }[];
  default?: unknown;
  helpText?: string;
}

// ─── Triggers ───

export interface PluginTriggerDeclaration {
  type: "webhook" | "polling" | "scheduled";
  name: string;
  displayName: string;
  description?: string;
  eventType: string;
  sampleOutput?: Record<string, unknown>;
  pollInterval?: number;
  configSchema?: Record<string, unknown>;
  inputFields?: AuthField[];
}

// ─── Actions ───

export interface PluginActionDeclaration {
  name: string;
  displayName: string;
  description?: string;
  inputFields?: AuthField[];
  outputSchema?: Record<string, unknown>;
  sampleOutput?: Record<string, unknown>;
  webhookOnly?: boolean;
  paramSchema?: {
    properties?: Record<string, { type?: string; description?: string }>;
    required?: string[];
  };
}

// ─── Hooks ───

export interface PluginHookDeclaration {
  hook: string;
  description?: string;
}

// ─── Runtime ───

export interface PluginContext {
  workspaceId: number;
  pluginId: number;
  pluginName: string;
  pluginVersion: string;
  config: Record<string, unknown>;
  connectionId?: number;
  connection?: Record<string, unknown>;
  db: any;
  log: (msg: string, level?: "info" | "warn" | "error" | "debug") => void;
  http: HttpClient;
  cache: PluginCache;
  signal?: AbortSignal;
}

export interface HttpClient {
  request<T = unknown>(opts: HttpRequestOptions): Promise<HttpResponse<T>>;
  get<T = unknown>(url: string, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
  post<T = unknown>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
  put<T = unknown>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
  patch<T = unknown>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
  delete<T = unknown>(url: string, opts?: Partial<HttpRequestOptions>): Promise<HttpResponse<T>>;
}

export interface HttpRequestOptions {
  method: string;
  url: string;
  headers?: Record<string, string>;
  params?: Record<string, string>;
  body?: unknown;
  timeout?: number;
  retry?: { maxRetries: number; delayMs: number };
  auth?: { type: string; credentials: Record<string, unknown> };
  signal?: AbortSignal;
}

export interface HttpResponse<T = unknown> {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
  ok: boolean;
}

export interface PluginCache {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlMs?: number): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
}

// ─── Execution ───

export type HookHandler = (ctx: PluginContext, payload: any) => Promise<any>;
export type ActionHandler = (ctx: PluginContext, params: any) => Promise<any>;
export type TriggerHandler = (ctx: PluginContext, config: any) => Promise<TriggerResult>;

export interface TriggerResult {
  items: Record<string, unknown>[];
  hasMore?: boolean;
  cursor?: string;
}

// ─── Workflow Executor ───

export interface WorkflowStep {
  id: string;
  type: "trigger" | "filter" | "action" | "delay" | "router";
  label: string;
  pluginId?: number;
  connectionId?: number;
  actionType?: string;
  params?: Record<string, unknown>;
  filters?: WorkflowFilter[];
  delayMinutes?: number;
  continueOnError?: boolean;
}

export interface WorkflowFilter {
  field: string;
  operator: "eq" | "neq" | "contains" | "not_contains" | "gt" | "gte" | "lt" | "lte" | "in" | "not_in" | "exists" | "not_exists" | "matches" | "starts_with" | "ends_with";
  value: unknown;
}

export interface WorkflowErrorConfig {
  retryOnFailure: boolean;
  maxRetries: number;
  retryDelayMs: number;
  notifyOnFailure: boolean;
  notificationEmail?: string;
  fallbackAction?: string;
}

// ─── Plugin Package ───

export interface PluginPackage {
  manifest: PluginManifest;
  default: new () => OrynPlugin;
}

// ─── Auth Provider ───

export interface AuthProvider {
  type: string;
  label: string;
  validate: (credentials: Record<string, unknown>) => Promise<boolean | { valid: boolean; error?: string }>;
  refresh?: (credentials: Record<string, unknown>) => Promise<Record<string, unknown>>;
  authenticate: (credentials: Record<string, unknown>) => Promise<{ accessToken?: string; refreshToken?: string; expiresAt?: string; metadata?: Record<string, unknown> }>;
}

// ─── Subscription ───

export interface PluginSubscription {
  id: string;
  pluginId: number;
  workspaceId: number;
  eventType: string;
  handler: (payload: any) => Promise<void>;
  filter?: (payload: any) => boolean;
}
