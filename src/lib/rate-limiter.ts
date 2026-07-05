const buckets = new Map<string, { tokens: number; lastRefill: number }>();

export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

const DEFAULTS: Record<string, RateLimitConfig> = {
  auth: { maxRequests: 10, windowMs: 60_000 },
  api: { maxRequests: 100, windowMs: 60_000 },
  upload: { maxRequests: 20, windowMs: 60_000 },
  webhook: { maxRequests: 200, windowMs: 60_000 },
};

export function checkRateLimit(
  key: string,
  config?: RateLimitConfig
): { allowed: boolean; remaining: number; resetMs: number } {
  const cfg = config || DEFAULTS.api;
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.lastRefill >= cfg.windowMs) {
    bucket = { tokens: cfg.maxRequests - 1, lastRefill: now };
    buckets.set(key, bucket);
    return { allowed: true, remaining: bucket.tokens, resetMs: cfg.windowMs };
  }
  if (bucket.tokens > 0) {
    bucket.tokens--;
    return { allowed: true, remaining: bucket.tokens, resetMs: cfg.lastRefill + cfg.windowMs - now };
  }
  return { allowed: false, remaining: 0, resetMs: cfg.windowMs - (now - bucket.lastRefill) };
}

export function rateLimitHeaders(
  key: string,
  config?: RateLimitConfig
): Record<string, string> {
  const result = checkRateLimit(key, config);
  return {
    "X-RateLimit-Limit": String(config?.maxRequests || DEFAULTS.api.maxRequests),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetMs / 1000)),
  };
}

// Periodic cleanup to prevent memory leak
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (now - bucket.lastRefill > 300_000) buckets.delete(key);
    }
  }, 60_000);
}
