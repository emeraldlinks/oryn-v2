type LogLevel = "info" | "warn" | "error" | "debug";

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  requestId?: string;
  workspaceId?: number;
  userId?: number;
  duration?: number;
  error?: string;
  [key: string]: unknown;
}

function formatLog(entry: LogEntry): string {
  const base = `[${entry.timestamp}] [${entry.level.toUpperCase()}] ${entry.message}`;
  const extras: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(entry)) {
    if (!["timestamp", "level", "message"].includes(k)) extras[k] = v;
  }
  if (Object.keys(extras).length > 0) {
    return `${base} ${JSON.stringify(extras)}`;
  }
  return base;
}

export const logger = {
  info(msg: string, meta?: Record<string, unknown>) {
    const entry: LogEntry = { timestamp: new Date().toISOString(), level: "info", message: msg, ...meta };
    console.log(formatLog(entry));
  },
  warn(msg: string, meta?: Record<string, unknown>) {
    const entry: LogEntry = { timestamp: new Date().toISOString(), level: "warn", message: msg, ...meta };
    console.warn(formatLog(entry));
  },
  error(msg: string, meta?: Record<string, unknown>) {
    const entry: LogEntry = { timestamp: new Date().toISOString(), level: "error", message: msg, ...meta };
    console.error(formatLog(entry));
  },
  debug(msg: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV !== "production") {
      const entry: LogEntry = { timestamp: new Date().toISOString(), level: "debug", message: msg, ...meta };
      console.debug(formatLog(entry));
    }
  },
};

let requestCounter = 0;
export function generateRequestId(): string {
  requestCounter++;
  return `req_${Date.now()}_${requestCounter}`;
}
