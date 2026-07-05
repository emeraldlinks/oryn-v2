import type {
  PluginManifest,
  PluginContext,
  HookHandler,
  ActionHandler,
  TriggerHandler,
  TriggerResult,
  HttpClient,
  PluginCache,
  HttpRequestOptions,
  HttpResponse,
  AuthProvider,
} from "./types";

export abstract class OrynPlugin {
  abstract manifest: PluginManifest;

  protected hooks = new Map<string, HookHandler>();
  protected actions = new Map<string, ActionHandler>();
  protected triggers = new Map<string, TriggerHandler>();
  protected authProviders = new Map<string, AuthProvider>();

  protected registerHook(hook: string, handler: HookHandler): void {
    this.hooks.set(hook, handler);
  }

  protected registerAction(name: string, handler: ActionHandler): void {
    this.actions.set(name, handler);
  }

  protected registerTrigger(name: string, handler: TriggerHandler): void {
    this.triggers.set(name, handler);
  }

  protected registerAuthProvider(name: string, provider: AuthProvider): void {
    this.authProviders.set(name, provider);
  }

  getHookHandler(hook: string): HookHandler | undefined {
    return this.hooks.get(hook);
  }

  getActionHandler(name: string): ActionHandler | undefined {
    return this.actions.get(name);
  }

  getTriggerHandler(name: string): TriggerHandler | undefined {
    return this.triggers.get(name);
  }

  getAuthProvider(name: string): AuthProvider | undefined {
    return this.authProviders.get(name);
  }

  getRegisteredHooks(): string[] {
    return [...this.hooks.keys()];
  }

  getRegisteredActions(): string[] {
    return [...this.actions.keys()];
  }

  getRegisteredTriggers(): string[] {
    return [...this.triggers.keys()];
  }

  getRegisteredAuthProviders(): string[] {
    return [...this.authProviders.keys()];
  }

  createHttpClient(ctx: PluginContext): HttpClient {
    return createHttpClient(ctx);
  }

  createCache(ctx: PluginContext): PluginCache {
    return createPluginCache(ctx);
  }

  onLoad?(ctx: PluginContext): Promise<void>;
  onUnload?(ctx: PluginContext): Promise<void>;
  onInstall?(ctx: PluginContext): Promise<void>;
  onUninstall?(ctx: PluginContext): Promise<void>;

  onActivate?(ctx: PluginContext): Promise<void>;
  onDeactivate?(ctx: PluginContext): Promise<void>;
  onConfigChange?(ctx: PluginContext, oldConfig: Record<string, unknown>, newConfig: Record<string, unknown>): Promise<void>;
}

// ─── HTTP Client ───

export function createHttpClient(ctx: PluginContext): HttpClient {
  async function request<T = unknown>(opts: HttpRequestOptions): Promise<HttpResponse<T>> {
    const url = new URL(opts.url);
    if (opts.params) {
      Object.entries(opts.params).forEach(([k, v]) => url.searchParams.set(k, v));
    }

    const headers: Record<string, string> = {
      ...(opts.headers || {}),
    };

    if (opts.auth) {
      const conn = ctx.connection;
      if (opts.auth.type === "apikey" && conn) {
        headers[opts.auth.credentials.headerKey as string || "X-API-Key"] = String(opts.auth.credentials.apiKey || conn.apiKey || "");
      } else if (opts.auth.type === "bearer_token") {
        headers["Authorization"] = `Bearer ${opts.auth.credentials.token || conn?.accessToken || ""}`;
      } else if (opts.auth.type === "basic_auth" && conn) {
        const encoded = Buffer.from(`${conn.username || ""}:${conn.password || ""}`).toString("base64");
        headers["Authorization"] = `Basic ${encoded}`;
      }
    }

    if (opts.body && typeof opts.body === "object" && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const maxRetries = opts.retry?.maxRetries ?? 0;
    const delayMs = opts.retry?.delayMs ?? 1000;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeout = opts.timeout || 30000;
        const timeoutId = setTimeout(() => controller.abort(), timeout);

        if (opts.signal) {
          opts.signal.addEventListener("abort", () => controller.abort());
        }

        const res = await fetch(url.toString(), {
          method: opts.method,
          headers,
          body: opts.body ? JSON.stringify(opts.body) : undefined,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        let data: T = null as T;
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          data = await res.json();
        } else {
          data = (await res.text()) as T;
        }

        const response: HttpResponse<T> = {
          status: res.status,
          statusText: res.statusText,
          headers: Object.fromEntries(res.headers.entries()),
          data,
          ok: res.ok,
        };

        if (!res.ok && attempt < maxRetries && res.status >= 500) {
          lastError = new Error(`HTTP ${res.status}: ${res.statusText}`);
          await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
          continue;
        }

        return response;
      } catch (err: any) {
        lastError = err;
        if (err.name === "AbortError") {
          throw new Error(`Request timeout after ${opts.timeout || 30000}ms: ${opts.url}`);
        }
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }

    throw lastError || new Error("Request failed");
  }

  return {
    request,
    get: <T>(url: string, opts?: Partial<HttpRequestOptions>) => request<T>({ ...opts, method: "GET", url } as HttpRequestOptions),
    post: <T>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>) => request<T>({ ...opts, method: "POST", url, body } as HttpRequestOptions),
    put: <T>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>) => request<T>({ ...opts, method: "PUT", url, body } as HttpRequestOptions),
    patch: <T>(url: string, body?: unknown, opts?: Partial<HttpRequestOptions>) => request<T>({ ...opts, method: "PATCH", url, body } as HttpRequestOptions),
    delete: <T>(url: string, opts?: Partial<HttpRequestOptions>) => request<T>({ ...opts, method: "DELETE", url } as HttpRequestOptions),
  };
}

// ─── Cache ───

export function createPluginCache(ctx: PluginContext): PluginCache {
  const prefix = `plugin:${ctx.pluginId}:${ctx.workspaceId}:`;
  const memory = new Map<string, { value: unknown; expiresAt: number }>();

  async function get<T = unknown>(key: string): Promise<T | null> {
    const mem = memory.get(prefix + key);
    if (mem && mem.expiresAt > Date.now()) return mem.value as T;
    memory.delete(prefix + key);
    return null;
  }

  async function set(key: string, value: unknown, ttlMs = 60000): Promise<void> {
    memory.set(prefix + key, { value, expiresAt: Date.now() + ttlMs });
  }

  async function delete_(key: string): Promise<void> {
    memory.delete(prefix + key);
  }

  async function clear(): Promise<void> {
    for (const key of memory.keys()) {
      if (key.startsWith(prefix)) memory.delete(key);
    }
  }

  return { get, set, delete: delete_, clear };
}
