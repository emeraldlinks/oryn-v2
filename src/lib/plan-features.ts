import { db } from "./db";

export const ALL_FEATURES = [
  { key: "unlimited_contacts", name: "Unlimited Contacts", description: "Store unlimited contact records" },
  { key: "unlimited_deals", name: "Unlimited Deals", description: "Create unlimited sales deals" },
  { key: "email_campaigns", name: "Email Campaigns", description: "Send bulk email campaigns" },
  { key: "ai_assistant", name: "AI Virtual Assistant", description: "AI-powered chat and automation" },
  { key: "whatsapp_integration", name: "WhatsApp Integration", description: "Direct WhatsApp messaging" },
  { key: "staff_management", name: "Staff Management", description: "Manage employees, shifts, attendance" },
  { key: "inventory_management", name: "Inventory Management", description: "Track stock, suppliers, orders" },
  { key: "project_management", name: "Project Management", description: "Projects, tasks, milestones" },
  { key: "plugin_marketplace", name: "Plugin Marketplace", description: "Install and manage plugins" },
  { key: "automation_workflows", name: "Automation Workflows", description: "Create automated workflows" },
  { key: "api_access", name: "API Access", description: "REST API and webhook access" },
  { key: "custom_reports", name: "Custom Reports", description: "Build custom reports and dashboards" },
  { key: "file_storage", name: "File Storage", description: "Upload and share files" },
  { key: "client_portal", name: "Client Portal", description: "Client self-service portal" },
  { key: "social_media", name: "Social Media", description: "Social media management" },
  { key: "payment_integration", name: "Payment Integration", description: "Accept payments via Paystack/Stripe" },
  { key: "mcp_server", name: "MCP Server", description: "Connect Claude Desktop, Cursor, Cline" },
  { key: "multiple_users", name: "Multiple Users", description: "Add team members to workspace" },
  { key: "priority_support", name: "Priority Support", description: "24/7 priority customer support" },
  { key: "custom_branding", name: "Custom Branding", description: "White-label with custom domain" },
] as const;

export type FeatureKey = typeof ALL_FEATURES[number]["key"];

export async function getPlanFeatures(planId: number): Promise<string[]> {
  const features = await db.PlanFeature.query()
    .where("planId", "=", planId)
    .where("isEnabled", "=", true)
    .get();
  return features.map((f: any) => f.featureKey);
}

export async function checkWorkspaceFeature(workspaceId: number, featureKey: string): Promise<boolean> {
  const sub = await db.Subscription.query()
    .where("workspaceId", "=", workspaceId)
    .where("status", "in", ["active", "trialing"])
    .first();
  if (!sub) return false;

  const plan = await db.SubscriptionPlan.get({ id: sub.planId });
  if (!plan || !plan.active) return false;

  // Check if plan has features as JSON array (backward compat)
  if (plan.features && Array.isArray(plan.features)) {
    return plan.features.includes(featureKey);
  }

  // Check PlanFeature rows
  const feat = await db.PlanFeature.query()
    .where("planId", "=", plan.id)
    .where("featureKey", "=", featureKey)
    .where("isEnabled", "=", true)
    .first();
  return !!feat;
}

export async function getWorkspacePlan(workspaceId: number) {
  const sub = await db.Subscription.query()
    .where("workspaceId", "=", workspaceId)
    .where("status", "in", ["active", "trialing"])
    .preload("plan")
    .first();
  return sub || null;
}
