import type { PluginManifest } from "./types";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateManifest(manifest: PluginManifest): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!manifest.name) errors.push("Plugin name is required");
  else if (!/^[a-z0-9_-]+$/.test(manifest.name)) errors.push("Plugin name must be lowercase alphanumeric with dashes/underscores");

  if (!manifest.displayName) errors.push("Display name is required");
  if (!manifest.version) errors.push("Version is required");
  else if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) errors.push("Version must be semver (e.g. 1.0.0)");

  if (manifest.dependencies?.length) {
    for (const dep of manifest.dependencies) {
      if (!dep.includes("@") && dep.includes(":")) {
        warnings.push(`Dependency "${dep}" should use format "name@version"`);
      }
    }
  }

  if (!manifest.triggers?.length && !manifest.actions?.length && !manifest.hooks?.length) {
    warnings.push("Plugin has no triggers, actions, or hooks — it may be a library");
  }

  if (manifest.triggers?.length) {
    const seen = new Set<string>();
    for (const t of manifest.triggers) {
      if (seen.has(t.name)) errors.push(`Duplicate trigger name: ${t.name}`);
      seen.add(t.name);
      if (!t.displayName) errors.push(`Trigger "${t.name}" requires a displayName`);
      if (!t.eventType && t.type !== "scheduled") errors.push(`Trigger "${t.name}" requires an eventType`);
    }
  }

  if (manifest.actions?.length) {
    const seen = new Set<string>();
    for (const a of manifest.actions) {
      if (seen.has(a.name)) errors.push(`Duplicate action name: ${a.name}`);
      seen.add(a.name);
      if (!a.displayName) errors.push(`Action "${a.name}" requires a displayName`);
    }
  }

  if (manifest.permissions?.length) {
    const validPermissions = [
      "contacts:read", "contacts:write", "messages:read", "messages:write",
      "invoices:read", "invoices:write", "tickets:read", "tickets:write",
      "projects:read", "projects:write", "tasks:read", "tasks:write",
      "files:read", "files:write", "inventory:read", "inventory:write",
      "staff:read", "staff:write", "ai:execute", "webhook:receive", "webhook:send",
      "settings:read", "settings:write", "users:read", "users:write",
      "automation:execute", "network:outbound", "storage:read", "storage:write",
    ];
    for (const perm of manifest.permissions) {
      if (!validPermissions.includes(perm)) {
        warnings.push(`Unknown permission: "${perm}"`);
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateConfig(schema: Record<string, unknown> | undefined, config: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!schema || !schema.properties) {
    return { valid: true, errors: [], warnings: [] };
  }

  const props = schema.properties as Record<string, { type: string; required?: boolean }>;
  const required = (schema.required as string[]) || [];

  for (const field of required) {
    if (config[field] === undefined || config[field] === null || config[field] === "") {
      errors.push(`Required config field "${field}" is missing`);
    }
  }

  for (const [key, value] of Object.entries(config)) {
    const prop = props[key];
    if (prop?.type && typeof value !== prop.type) {
      if (prop.type === "number" && typeof value === "string" && !isNaN(Number(value))) continue;
      warnings.push(`Config field "${key}" should be type "${prop.type}", got "${typeof value}"`);
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}
