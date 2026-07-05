import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

const STRIPE_API = "https://api.stripe.com/v1";

export const manifest: PluginManifest = {
  name: "stripe",
  displayName: "Stripe",
  version: "1.0.0",
  description: "Process payments, sync invoices, and manage subscriptions via Stripe. Automatically create invoices and sync payment status.",
  author: "Oryn",
  permissions: ["invoices:read", "invoices:write", "settings:write"],
  actions: [
    {
      name: "create_payment_link",
      displayName: "Create Payment Link",
      description: "Create a Stripe payment link for a product or price",
      inputFields: [
        { key: "priceId", label: "Price ID", type: "text", required: true, placeholder: "price_xxxxx" },
        { key: "quantity", label: "Quantity", type: "text", required: false, placeholder: "1" },
        { key: "afterCompletion", label: "After Completion", type: "select", required: false, options: [{ label: "Redirect", value: "redirect" }, { label: "Return to cart", value: "reload" }] },
      ],
    },
    {
      name: "create_invoice",
      displayName: "Create Invoice",
      description: "Create a Stripe invoice for a customer",
      inputFields: [
        { key: "customerId", label: "Customer ID", type: "text", required: true, placeholder: "cus_xxxxx" },
        { key: "daysUntilDue", label: "Days Until Due", type: "text", required: false, placeholder: "30" },
        { key: "description", label: "Description", type: "textarea", required: false },
      ],
    },
    {
      name: "list_products",
      displayName: "List Products",
      description: "List all active products in Stripe",
      inputFields: [
        { key: "limit", label: "Limit", type: "text", required: false, placeholder: "10" },
      ],
    },
  ],
  triggers: [],
  auth: [{
    type: "bearer_token",
    label: "Secret Key",
    description: "Your Stripe secret key (sk_live_xxx or sk_test_xxx)",
    fields: [{ key: "secretKey", label: "Secret Key", type: "password", required: true, placeholder: "sk_live_xxxxxxxxxxxxx" }],
  }],
};

export default class StripePlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("Stripe plugin loaded", "info");

    this.registerAction("create_payment_link", async (ctx, params) => {
      const body = new URLSearchParams();
      body.append("line_items[0][price]", params.priceId as string);
      body.append("line_items[0][quantity]", String(params.quantity || 1));
      if (params.afterCompletion) body.append("after_completion[type]", params.afterCompletion as string);
      const res = await ctx.http.post(`${STRIPE_API}/payment_links`, body.toString(), {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });
      if (!res.ok) throw new Error(`Stripe API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { id: d.id, url: d.url, active: d.active };
    });

    this.registerAction("create_invoice", async (ctx, params) => {
      const body = new URLSearchParams();
      body.append("customer", params.customerId as string);
      if (params.daysUntilDue) body.append("days_until_due", String(params.daysUntilDue));
      if (params.description) body.append("description", params.description as string);
      const res = await ctx.http.post(`${STRIPE_API}/invoices`, body.toString(), {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });
      if (!res.ok) throw new Error(`Stripe API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { id: d.id, number: d.number, status: d.status, hostedInvoiceUrl: d.hosted_invoice_url };
    });

    this.registerAction("list_products", async (ctx, params) => {
      const limit = params.limit || 10;
      const res = await ctx.http.get(`${STRIPE_API}/products?active=true&limit=${limit}`, {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });
      if (!res.ok) throw new Error(`Stripe API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { products: d.data?.map((p: any) => ({ id: p.id, name: p.name, description: p.description, active: p.active })) || [] };
    });
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("Stripe plugin installed. Configure your Secret Key in connection settings, then use payment actions in your flows.", "info");
  }

  async onUnload(_context: PluginContext): Promise<void> {
  }
}
