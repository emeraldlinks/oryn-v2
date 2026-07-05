import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

export const manifest: PluginManifest = {
  name: "shopify",
  displayName: "Shopify",
  version: "1.0.0",
  description: "Sync orders, products, and customers between Shopify and your CRM. Automatically create contacts from new orders and update inventory.",
  author: "Oryn",
  permissions: ["contacts:read", "contacts:write", "inventory:read"],
  actions: [
    {
      name: "get_orders",
      displayName: "Get Orders",
      description: "Retrieve recent Shopify orders with optional status filter",
      inputFields: [
        { key: "status", label: "Status", type: "select", required: false, options: [{ label: "Any", value: "any" }, { label: "Open", value: "open" }, { label: "Closed", value: "closed" }, { label: "Cancelled", value: "cancelled" }] },
        { key: "limit", label: "Limit", type: "text", required: false, placeholder: "50" },
      ],
    },
    {
      name: "get_products",
      displayName: "Get Products",
      description: "Retrieve Shopify products",
      inputFields: [
        { key: "limit", label: "Limit", type: "text", required: false, placeholder: "50" },
        { key: "sinceId", label: "Since ID", type: "text", required: false, placeholder: "For pagination" },
      ],
    },
    {
      name: "create_webhook",
      displayName: "Create Webhook",
      description: "Register a Shopify webhook to receive real-time events",
      inputFields: [
        { key: "topic", label: "Topic", type: "select", required: true, options: [{ label: "Orders Create", value: "orders/create" }, { label: "Orders Update", value: "orders/updated" }, { label: "Products Create", value: "products/create" }, { label: "Products Update", value: "products/update" }] },
        { key: "address", label: "Callback URL", type: "url", required: true },
      ],
    },
  ],
  triggers: [],
  auth: [{
    type: "apikey",
    label: "Shopify Access Token",
    description: "Your Shopify admin API access token",
    fields: [
      { key: "accessToken", label: "Access Token", type: "password", required: true, placeholder: "shpat_xxxxxxxxxxx" },
      { key: "storeDomain", label: "Store Domain", type: "text", required: true, placeholder: "my-store.myshopify.com" },
    ],
  }],
};

export default class ShopifyPlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("Shopify plugin loaded", "info");

    this.registerAction("get_orders", async (ctx, params) => {
      const domain = this.getDomain(ctx);
      const qp = new URLSearchParams();
      if (params.status && params.status !== "any") qp.set("status", params.status as string);
      qp.set("limit", String(params.limit || 50));
      const res = await ctx.http.get(`https://${domain}/admin/api/2024-01/orders.json?${qp.toString()}`, {
        headers: { "X-Shopify-Access-Token": this.getToken(ctx) },
      });
      if (!res.ok) throw new Error(`Shopify API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { orders: d.orders?.map((o: any) => ({ id: o.id, name: o.name, totalPrice: o.total_price, financialStatus: o.financial_status, fulfillmentStatus: o.fulfillment_status, createdAt: o.created_at, email: o.email })) || [] };
    });

    this.registerAction("get_products", async (ctx, params) => {
      const domain = this.getDomain(ctx);
      const qp = new URLSearchParams();
      qp.set("limit", String(params.limit || 50));
      if (params.sinceId) qp.set("since_id", String(params.sinceId));
      const res = await ctx.http.get(`https://${domain}/admin/api/2024-01/products.json?${qp.toString()}`, {
        headers: { "X-Shopify-Access-Token": this.getToken(ctx) },
      });
      if (!res.ok) throw new Error(`Shopify API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { products: d.products?.map((p: any) => ({ id: p.id, title: p.title, status: p.status, vendor: p.vendor, productType: p.product_type, variants: p.variants?.length || 0 })) || [] };
    });

    this.registerAction("create_webhook", async (ctx, params) => {
      const domain = this.getDomain(ctx);
      const res = await ctx.http.post(`https://${domain}/admin/api/2024-01/webhooks.json`, {
        webhook: {
          topic: params.topic,
          address: params.address,
          format: "json",
        },
      }, { headers: { "X-Shopify-Access-Token": this.getToken(ctx), "Content-Type": "application/json" } });
      if (!res.ok) throw new Error(`Shopify API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { id: d.webhook?.id, topic: d.webhook?.topic, address: d.webhook?.address };
    });
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("Shopify plugin installed. Configure your Store Domain and Access Token in connection settings.", "info");
  }

  async onUnload(_context: PluginContext): Promise<void> {
  }

  private getDomain(ctx: PluginContext): string {
    const domain = (ctx.connection as any)?.storeDomain || (ctx.config as any)?.storeDomain;
    if (!domain) throw new Error("Shopify store domain not configured. Add a connection with a Store Domain.");
    return domain.replace(/^https?:\/\//, "");
  }

  private getToken(ctx: PluginContext): string {
    const token = (ctx.connection as any)?.accessToken || (ctx.config as any)?.accessToken;
    if (!token) throw new Error("Shopify access token not configured.");
    return token;
  }
}
