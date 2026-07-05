const windows = new Map<string, { tokens: number; lastRefill: number }>();

interface RateLimitConfig {
  maxTokens: number;
  refillRate: number;
  refillIntervalMs: number;
}

const DEFAULT_LIMITS: Record<string, RateLimitConfig> = {
  default: { maxTokens: 60, refillRate: 1, refillIntervalMs: 1000 },
  "github": { maxTokens: 5000, refillRate: 50, refillIntervalMs: 1000 },
  "google": { maxTokens: 100, refillRate: 10, refillIntervalMs: 1000 },
  "shopify": { maxTokens: 40, refillRate: 2, refillIntervalMs: 1000 },
  "slack": { maxTokens: 100, refillRate: 1, refillIntervalMs: 1000 },
  "stripe": { maxTokens: 100, refillRate: 10, refillIntervalMs: 1000 },
};

export class RateLimiter {
  private limits: Map<string, RateLimitConfig>;

  constructor(customLimits?: Record<string, RateLimitConfig>) {
    this.limits = new Map(Object.entries({ ...DEFAULT_LIMITS, ...customLimits }));
  }

  canExecute(pluginName: string): boolean {
    const config = this.limits.get(pluginName) || this.limits.get("default")!;
    const key = `rate:${pluginName}`;
    const now = Date.now();
    let window = windows.get(key);

    if (!window) {
      window = { tokens: config.maxTokens, lastRefill: now };
      windows.set(key, window);
    }

    const elapsed = now - window.lastRefill;
    const refills = Math.floor(elapsed / config.refillIntervalMs);
    if (refills > 0) {
      window.tokens = Math.min(config.maxTokens, window.tokens + refills * config.refillRate);
      window.lastRefill += refills * config.refillIntervalMs;
    }

    if (window.tokens <= 0) return false;
    window.tokens--;
    return true;
  }

  async waitForSlot(pluginName: string, timeoutMs = 30000): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (this.canExecute(pluginName)) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  }

  getRemainingTokens(pluginName: string): number {
    const config = this.limits.get(pluginName) || this.limits.get("default")!;
    const window = windows.get(`rate:${pluginName}`);
    if (!window) return config.maxTokens;
    return window.tokens;
  }

  static reset(pluginName?: string): void {
    if (pluginName) {
      windows.delete(`rate:${pluginName}`);
    } else {
      windows.clear();
    }
  }
}

export const globalRateLimiter = new RateLimiter();
