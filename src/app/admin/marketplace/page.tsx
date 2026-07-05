"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, ShoppingBag, Download, ExternalLink, Search, Star, CheckCircle, Zap } from "lucide-react";

interface MarketplacePlugin {
  name: string;
  displayName: string;
  version: string;
  description: string;
  author: string;
  repositoryUrl: string;
  iconUrl?: string;
  permissions: string[];
  category: string;
  downloads: number;
  rating: number;
  price: number;
}

const AVAILABLE_PLUGINS: MarketplacePlugin[] = [
  {
    name: "slack",
    displayName: "Slack",
    version: "1.0.0",
    description: "Send notifications and messages to Slack channels. Get alerts for tickets, invoices, and new contacts. Register hooks for any Oryn event.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/slack-plugin",
    permissions: ["messages:write", "settings:read"],
    category: "Communication",
    downloads: 1200,
    rating: 4.5,
    price: 0,
  },
  {
    name: "telegram",
    displayName: "Telegram",
    version: "1.0.0",
    description: "Receive notifications and interact with your CRM via Telegram bot. Automate responses, get real-time alerts for deals, tickets, and more.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/telegram-plugin",
    permissions: ["messages:read", "messages:write"],
    category: "Communication",
    downloads: 890,
    rating: 4.2,
    price: 0,
  },
  {
    name: "sendgrid",
    displayName: "SendGrid Email",
    version: "1.0.0",
    description: "Enhanced email delivery via SendGrid API with open/click tracking, templates, and advanced analytics for your marketing campaigns.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/sendgrid-plugin",
    permissions: ["messages:write", "settings:write"],
    category: "Email",
    downloads: 2100,
    rating: 4.8,
    price: 0,
  },
  {
    name: "calendly",
    displayName: "Calendly",
    version: "1.0.0",
    description: "Sync appointments, create scheduling links, and automate meeting workflows. Automatically log meetings from scheduled events.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/calendly-plugin",
    permissions: ["contacts:read", "settings:read", "settings:write"],
    category: "Calendar",
    downloads: 1500,
    rating: 4.6,
    price: 0,
  },
  {
    name: "stripe",
    displayName: "Stripe",
    version: "1.0.0",
    description: "Process payments, sync invoices, and manage subscriptions via Stripe. Automatically create invoices and sync payment status.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/stripe-plugin",
    permissions: ["invoices:read", "invoices:write", "settings:write"],
    category: "Payments",
    downloads: 3400,
    rating: 4.9,
    price: 0,
  },
  {
    name: "github",
    displayName: "GitHub",
    version: "1.0.0",
    description: "Link tickets to GitHub issues, push project updates, and automate development workflows. Create issues from support tickets automatically.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/github-plugin",
    permissions: ["tickets:read", "tickets:write", "projects:read", "tasks:read"],
    category: "Developer Tools",
    downloads: 780,
    rating: 4.3,
    price: 0,
  },
  {
    name: "shopify",
    displayName: "Shopify",
    version: "1.0.0",
    description: "Sync orders, products, and customers between Shopify and your CRM. Automatically create contacts from new orders and update inventory.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/shopify-plugin",
    permissions: ["contacts:read", "contacts:write", "inventory:read"],
    category: "E-commerce",
    downloads: 2600,
    rating: 4.7,
    price: 0,
  },
  {
    name: "google-workspace",
    displayName: "Google Workspace",
    version: "1.0.0",
    description: "Sync contacts, calendar events, and drive files with Google Workspace. Two-way sync for contacts and calendar events.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/google-workspace-plugin",
    permissions: ["contacts:read", "contacts:write", "files:read", "files:write", "settings:write"],
    category: "Productivity",
    downloads: 1900,
    rating: 4.4,
    price: 0,
  },
  {
    name: "mcp",
    displayName: "MCP Server",
    version: "1.0.0",
    description: "Model Context Protocol server — lets Claude Desktop, Cursor, Cline, and other MCP-compatible AI apps connect directly to your workspace data. Exposes contacts, deals, tickets, projects, tasks as MCP tools and resources.",
    author: "Oryn",
    repositoryUrl: "https://github.com/oryn/mcp-plugin",
    permissions: ["contacts:read", "contacts:write", "tickets:read", "tickets:write", "deals:read", "projects:read", "tasks:read", "tasks:write", "files:read", "invoices:read", "messages:read", "messages:write", "settings:read"],
    category: "Developer Tools",
    downloads: 340,
    rating: 4.9,
    price: 0,
  },
];

const CATEGORIES = ["All", "Communication", "Email", "Calendar", "Payments", "Developer Tools", "E-commerce", "Productivity"];

export default function MarketplacePage() {
  const [installing, setInstalling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [installedPlugins, setInstalledPlugins] = useState<Set<string>>(new Set());
  const [loadingInstalled, setLoadingInstalled] = useState(true);

  useEffect(() => {
    fetch("/api/admin/plugins")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setInstalledPlugins(new Set(data.map((p: any) => p.name)));
        }
      })
      .catch(() => {})
      .finally(() => setLoadingInstalled(false));
  }, []);

  const filtered = AVAILABLE_PLUGINS.filter((p) => {
    const matchesSearch = p.displayName.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === "All" || p.category === category;
    return matchesSearch && matchesCategory;
  });

  async function handleInstall(plugin: MarketplacePlugin) {
    setInstalling(plugin.name);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/admin/plugins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: plugin.name,
          displayName: plugin.displayName,
          version: plugin.version,
          description: plugin.description,
          author: plugin.author,
          repositoryUrl: plugin.repositoryUrl,
          permissions: plugin.permissions,
          status: "active",
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Installation failed");
      }
      setInstalledPlugins(new Set([...installedPlugins, plugin.name]));
      setSuccess(`${plugin.displayName} installed successfully! Configure it in Settings > Plugins.`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setInstalling(null);
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <ShoppingBag className="h-8 w-8 text-orange-500" />
        <h1 className="text-2xl font-bold">Plugin Marketplace</h1>
      </div>

      <p className="text-muted-foreground">
        Extend your CRM with plugins. Each plugin registers hooks, actions, and triggers
        that integrate seamlessly into your automation flows. All plugins are free and open source.
      </p>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert className="border-green-500 bg-green-50 dark:bg-green-950">
          <AlertDescription className="text-green-700 dark:text-green-300 flex items-center gap-2">
            <CheckCircle className="h-4 w-4" /> {success}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search plugins..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {CATEGORIES.map((cat) => (
            <Badge
              key={cat}
              variant={category === cat ? "default" : "outline"}
              className="cursor-pointer"
              onClick={() => setCategory(cat)}
            >
              {cat}
            </Badge>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((plugin) => {
          const isInstalled = installedPlugins.has(plugin.name);
          return (
            <Card key={plugin.name} className="flex flex-col relative">
              {plugin.price > 0 && (
                <div className="absolute top-3 right-3">
                  <Badge className="bg-amber-500">${plugin.price.toFixed(2)}</Badge>
                </div>
              )}
              <CardHeader>
                <div className="flex items-start justify-between">
                  <CardTitle className="text-lg">{plugin.displayName}</CardTitle>
                  <Badge variant="outline" className="text-xs">{plugin.category}</Badge>
                </div>
                <CardDescription>{plugin.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                <div className="space-y-2 text-sm text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>By {plugin.author}</span>
                    <span>v{plugin.version}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                      {plugin.rating}
                    </span>
                    <span>{plugin.downloads.toLocaleString()} downloads</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">License</span>
                    <Badge variant="secondary" className="text-xs">
                      {plugin.price === 0 ? "Free" : `$${plugin.price.toFixed(2)}`}
                    </Badge>
                  </div>
                  <div className="pt-2">
                    <span className="text-xs font-medium">Permissions:</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {plugin.permissions.map((perm) => (
                        <Badge key={perm} variant="secondary" className="text-xs">{perm}</Badge>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
              <CardFooter className="border-t pt-4 flex gap-2">
                {isInstalled ? (
                  <div className="w-full flex items-center justify-center gap-2 py-2 rounded-md bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-300 text-sm font-medium">
                    <CheckCircle className="h-4 w-4" />
                    Installed
                  </div>
                ) : (
                  <Button
                    className="w-full"
                    onClick={() => handleInstall(plugin)}
                    disabled={installing === plugin.name || loadingInstalled}
                  >
                    {installing === plugin.name ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="mr-2 h-4 w-4" />
                    )}
                    {plugin.price === 0 ? "Install Free" : `Buy $${plugin.price.toFixed(2)}`}
                  </Button>
                )}
                {plugin.repositoryUrl && (
                  <Button variant="outline" size="icon" asChild>
                    <a href={plugin.repositoryUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </CardFooter>
            </Card>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <ShoppingBag className="h-12 w-12 mx-auto mb-4 opacity-30" />
          <p>No plugins found matching your search.</p>
        </div>
      )}
    </div>
  );
}
