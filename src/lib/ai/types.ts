export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ProviderConfig {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  modelName?: string;
  systemPrompt?: string;
}

export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
}

export interface ChatResponse {
  content: string;
  provider: string;
  model: string;
}

export interface ActionParam {
  type: "string" | "number" | "boolean";
  description: string;
  required?: boolean;
}

export interface ActionDefinition {
  type: string;
  description: string;
  params: Record<string, ActionParam>;
  handler: string;
  category: string;
  minRole: string;
  requiredFeature?: string;
}

export interface IntentResult {
  type: "action" | "conversation" | "sequence" | "workflow_done";
  action?: string;
  params?: Record<string, unknown>;
  reply: string;
  steps?: SequenceStep[];
  summary?: string;
}

export interface SequenceStep {
  action: string;
  params: Record<string, unknown>;
  reply: string;
  status?: "pending" | "running" | "completed" | "failed";
  result?: unknown;
  error?: string;
}

export type ConsentMode = "auto" | "certain" | "confirm_all";

export interface ActionContext {
  wsId: number;
  userId: number;
  userRole: string;
  userEmail: string;
  canUseStaffManagement: boolean;
  canUseInventory: boolean;
  consentMode?: ConsentMode;
}

export function requiresConsent(actionType: string, consentMode: ConsentMode): boolean {
  if (consentMode === "auto") return false;
  if (consentMode === "confirm_all") return true;

  const consentPrefixes = [
    "delete_", "destroy_", "remove_",
    "create_", "update_", "edit_", "set_", "add_", "send_",
  ];
  const consentActions = new Set(["logout_user", "navigate_to_page"]);

  if (consentActions.has(actionType)) return true;
  if (consentPrefixes.some((p) => actionType.startsWith(p))) return true;

  return false;
}

export interface UserPermission {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface WorkspaceFile {
  path: string;
  content: string;
  size: number;
}

export interface ReportSection {
  title: string;
  findings: string[];
  data?: unknown;
}

export interface Report {
  title: string;
  summary: string;
  sections: ReportSection[];
  generatedAt: string;
}

export const ROLE_HIERARCHY = ["superadmin", "admin", "manager", "employee", "client"] as const;

export function hasMinRole(userRole: string, minRole: string): boolean {
  const userIdx = ROLE_HIERARCHY.indexOf(userRole as any);
  const minIdx = ROLE_HIERARCHY.indexOf(minRole as any);
  if (userIdx === -1) return false;
  if (minIdx === -1) return false;
  return userIdx <= minIdx;
}

export function checkFeatureFlag(ctx: ActionContext, feature: string): boolean {
  if (feature === "staff") return ctx.canUseStaffManagement;
  if (feature === "inventory") return ctx.canUseInventory;
  return true;
}
