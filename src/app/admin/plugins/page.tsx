"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Puzzle, Plus, Settings2, Trash2, Wifi, Plug, Webhook, KeyRound, Activity, Play, ExternalLink } from "lucide-react";

interface Plugin {
  id: number; name: string; displayName: string; version: string; description?: string;
  author?: string; repositoryUrl?: string; iconUrl?: string; categories?: string[];
  permissions?: string[]; config?: Record<string, unknown>; configSchema?: Record<string, unknown>;
  dependencies?: string[]; status: string; lastError?: string; installCount: number;
  runCount: number; isInternal: boolean; lastRunAt?: string; createdAt: string;
}

interface Connection {
  id: number; pluginId: number; name: string; authType: string;
  apiBaseUrl?: string; active: boolean; healthStatus?: string; lastTestedAt?: string;
}

export default function PluginsPage() {
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("installed");
  const [selectedPlugin, setSelectedPlugin] = useState<Plugin | null>(null);
  const [saving, setSaving] = useState(false);

  const [installForm, setInstallForm] = useState({
    name: "", displayName: "", version: "1.0.0", description: "", author: "",
    repositoryUrl: "", categories: "",
  });
  const [configForm, setConfigForm] = useState("");
  const [showInstall, setShowInstall] = useState(false);

  const [connectionForm, setConnectionForm] = useState({
    pluginId: "", name: "", authType: "apikey", apiBaseUrl: "", scopes: "",
    apiKey: "", token: "", username: "", password: "",
  });
  const [showConnection, setShowConnection] = useState(false);
  const [testingConnection, setTestingConnection] = useState<number | null>(null);

  useEffect(() => { loadAll(); }, []);

  async function loadAll() {
    try {
      const [pluginsRes, connsRes] = await Promise.all([
        fetch("/api/admin/plugins"),
        fetch("/api/plugins/connections"),
      ]);
      const pluginsData = await pluginsRes.json();
      const connsData = await connsRes.json();
      setPlugins(Array.isArray(pluginsData) ? pluginsData : []);
      setConnections(Array.isArray(connsData) ? connsData : []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleInstall() {
    setSaving(true); setError(null);
    try {
      const res = await fetch("/api/admin/plugins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...installForm,
          categories: installForm.categories.split(",").map((c) => c.trim()).filter(Boolean),
        }),
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error); }
      setShowInstall(false);
      setInstallForm({ name: "", displayName: "", version: "1.0.0", description: "", author: "", repositoryUrl: "", categories: "" });
      await loadAll();
    } catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  }

  async function handleToggleStatus(plugin: Plugin) {
    setSaving(true);
    try {
      const newStatus = plugin.status === "active" ? "inactive" : "active";
      const res = await fetch("/api/admin/plugins", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: plugin.id, status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to toggle");
      await loadAll();
    } catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  }

  async function handleSaveConfig() {
    if (!selectedPlugin) return;
    setSaving(true); setError(null);
    try {
      let parsed: Record<string, unknown>;
      try { parsed = JSON.parse(configForm); } catch { parsed = { raw: configForm }; }
      const res = await fetch("/api/admin/plugins", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedPlugin.id, config: parsed }),
      });
      if (!res.ok) throw new Error("Failed to save");
      setSelectedPlugin(null);
      await loadAll();
    } catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  }

  async function handleUninstall(id: number) {
    if (!confirm("Uninstall this plugin? All connections and webhooks will remain.")) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/plugins?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to uninstall");
      await loadAll();
    } catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  }

  async function handleCreateConnection() {
    setSaving(true); setError(null);
    try {
      const credentials: Record<string, string> = {};
      if (connectionForm.authType === "apikey") credentials.apiKey = connectionForm.apiKey;
      else if (connectionForm.authType === "bearer_token") credentials.token = connectionForm.token;
      else if (connectionForm.authType === "basic_auth") { credentials.username = connectionForm.username; credentials.password = connectionForm.password; }

      const res = await fetch("/api/plugins/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pluginId: Number(connectionForm.pluginId),
          name: connectionForm.name,
          authType: connectionForm.authType,
          credentials,
          apiBaseUrl: connectionForm.apiBaseUrl,
          scopes: connectionForm.scopes,
        }),
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error); }
      setShowConnection(false);
      setConnectionForm({ pluginId: "", name: "", authType: "apikey", apiBaseUrl: "", scopes: "", apiKey: "", token: "", username: "", password: "" });
      await loadAll();
    } catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  }

  async function handleTestConnection(id: number) {
    setTestingConnection(id);
    try {
      const res = await fetch("/api/plugins/connections/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const result = await res.json();
      await loadAll();
    } catch {}
    finally { setTestingConnection(null); }
  }

  async function handleDeleteConnection(id: number) {
    if (!confirm("Delete this connection?")) return;
    try {
      await fetch(`/api/plugins/connections?id=${id}`, { method: "DELETE" });
      await loadAll();
    } catch {}
  }

  function openConfig(plugin: Plugin) {
    setSelectedPlugin(plugin);
    setConfigForm(JSON.stringify(plugin.config || {}, null, 2));
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Loader2 className="h-8 w-8 animate-spin" />
    </div>
  );

  const activePlugins = plugins.filter((p) => p.status === "active");

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Puzzle className="h-8 w-8 text-purple-500" />
          <div>
            <h1 className="text-2xl font-bold">Plugin Center</h1>
            <p className="text-sm text-muted-foreground">
              {activePlugins.length} active · {plugins.length} total · {connections.length} connections
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowConnection(!showConnection)}>
            <Plug className="mr-2 h-4 w-4" />
            Add Connection
          </Button>
          <Button onClick={() => setShowInstall(!showInstall)}>
            <Plus className="mr-2 h-4 w-4" />
            Install Plugin
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {showConnection && (
        <Card>
          <CardHeader><CardTitle>New Connection</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Plugin</Label>
                <select className="w-full p-2 border rounded-md" value={connectionForm.pluginId}
                  onChange={(e) => setConnectionForm({ ...connectionForm, pluginId: e.target.value })}>
                  <option value="">Select plugin...</option>
                  {plugins.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
                </select>
              </div>
              <div>
                <Label>Connection Name</Label>
                <Input value={connectionForm.name} onChange={(e) => setConnectionForm({ ...connectionForm, name: e.target.value })} placeholder="My GitHub Account" />
              </div>
              <div>
                <Label>Auth Type</Label>
                <select className="w-full p-2 border rounded-md" value={connectionForm.authType}
                  onChange={(e) => setConnectionForm({ ...connectionForm, authType: e.target.value })}>
                  <option value="apikey">API Key</option>
                  <option value="bearer_token">Bearer Token</option>
                  <option value="basic_auth">Basic Auth</option>
                  <option value="oauth2">OAuth 2.0</option>
                </select>
              </div>
              <div>
                <Label>API Base URL (optional)</Label>
                <Input value={connectionForm.apiBaseUrl} onChange={(e) => setConnectionForm({ ...connectionForm, apiBaseUrl: e.target.value })} placeholder="https://api.github.com" />
              </div>
            </div>

            {connectionForm.authType === "apikey" && (
              <div><Label>API Key</Label><Input type="password" value={connectionForm.apiKey} onChange={(e) => setConnectionForm({ ...connectionForm, apiKey: e.target.value })} /></div>
            )}
            {connectionForm.authType === "bearer_token" && (
              <div><Label>Bearer Token</Label><Input type="password" value={connectionForm.token} onChange={(e) => setConnectionForm({ ...connectionForm, token: e.target.value })} /></div>
            )}
            {connectionForm.authType === "basic_auth" && (
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Username</Label><Input value={connectionForm.username} onChange={(e) => setConnectionForm({ ...connectionForm, username: e.target.value })} /></div>
                <div><Label>Password</Label><Input type="password" value={connectionForm.password} onChange={(e) => setConnectionForm({ ...connectionForm, password: e.target.value })} /></div>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <Button onClick={handleCreateConnection} disabled={saving || !connectionForm.pluginId || !connectionForm.name}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Add Connection
              </Button>
              <Button variant="ghost" onClick={() => setShowConnection(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {showInstall && (
        <Card>
          <CardHeader><CardTitle>Install Plugin</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Name (slug)</Label><Input value={installForm.name} onChange={(e) => setInstallForm({ ...installForm, name: e.target.value })} placeholder="my-plugin" /></div>
              <div><Label>Display Name</Label><Input value={installForm.displayName} onChange={(e) => setInstallForm({ ...installForm, displayName: e.target.value })} placeholder="My Plugin" /></div>
              <div><Label>Version</Label><Input value={installForm.version} onChange={(e) => setInstallForm({ ...installForm, version: e.target.value })} /></div>
              <div><Label>Author</Label><Input value={installForm.author} onChange={(e) => setInstallForm({ ...installForm, author: e.target.value })} /></div>
            </div>
            <div><Label>Description</Label><Input value={installForm.description} onChange={(e) => setInstallForm({ ...installForm, description: e.target.value })} /></div>
            <div><Label>Categories (comma-separated)</Label><Input value={installForm.categories} onChange={(e) => setInstallForm({ ...installForm, categories: e.target.value })} /></div>
            <div><Label>Repository URL</Label><Input value={installForm.repositoryUrl} onChange={(e) => setInstallForm({ ...installForm, repositoryUrl: e.target.value })} /></div>
            <div className="flex gap-3 pt-2">
              <Button onClick={handleInstall} disabled={saving || !installForm.name || !installForm.displayName}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Install
              </Button>
              <Button variant="ghost" onClick={() => setShowInstall(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedPlugin && (
        <Card>
          <CardHeader><CardTitle>Configure: {selectedPlugin.displayName}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Label>Configuration (JSON)</Label>
            <Textarea value={configForm} onChange={(e) => setConfigForm(e.target.value)} rows={10} className="font-mono text-sm" />
            <div className="flex gap-3">
              <Button onClick={handleSaveConfig} disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
              </Button>
              <Button variant="ghost" onClick={() => setSelectedPlugin(null)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="installed">Installed ({plugins.length})</TabsTrigger>
          <TabsTrigger value="connections">Connections ({connections.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="installed" className="space-y-4">
          {plugins.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">
              <Puzzle className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium">No plugins installed</p>
              <p className="text-sm">Install plugins from the Marketplace or use the Install form above.</p>
            </CardContent></Card>
          ) : (
            <div className="grid gap-4">
              {plugins.map((plugin) => (
                <Card key={plugin.id}>
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-4">
                        <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg">
                          <Puzzle className="h-6 w-6 text-purple-600 dark:text-purple-300" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-lg">{plugin.displayName}</h3>
                            <Badge variant="outline" className="text-xs">{plugin.version}</Badge>
                            <Badge variant={plugin.status === "active" ? "default" : "secondary"}>{plugin.status}</Badge>
                            {plugin.isInternal && <Badge variant="secondary" className="text-xs">System</Badge>}
                          </div>
                          {plugin.description && <p className="text-sm text-muted-foreground mt-1">{plugin.description}</p>}
                          {plugin.categories && plugin.categories.length > 0 && (
                            <div className="flex gap-1 mt-2">
                              {plugin.categories.map((cat) => <Badge key={cat} variant="outline" className="text-xs">{cat}</Badge>)}
                            </div>
                          )}
                          <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                            {plugin.author && <span>By {plugin.author}</span>}
                            <span>{plugin.runCount} runs</span>
                            {plugin.lastRunAt && <span>Last run: {new Date(plugin.lastRunAt).toLocaleString()}</span>}
                          </div>
                          {plugin.dependencies && plugin.dependencies.length > 0 && (
                            <p className="text-xs text-muted-foreground mt-1">Dependencies: {plugin.dependencies.join(", ")}</p>
                          )}
                          {plugin.lastError && (
                            <div className="flex items-center gap-2 mt-2 text-xs text-red-500">
                              <Activity className="h-3 w-3" />{plugin.lastError}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch checked={plugin.status === "active"} onCheckedChange={() => handleToggleStatus(plugin)} />
                        <Button variant="ghost" size="sm" onClick={() => openConfig(plugin)} title="Configure">
                          <Settings2 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleUninstall(plugin.id)} title="Uninstall">
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="connections" className="space-y-4">
          {connections.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">
              <Plug className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium">No connections</p>
              <p className="text-sm">Add connections to link plugins with external services like GitHub, Gmail, or Shopify.</p>
            </CardContent></Card>
          ) : (
            <div className="grid gap-4">
              {connections.map((conn) => {
                const plugin = plugins.find((p) => p.id === conn.pluginId);
                return (
                  <Card key={conn.id}>
                    <CardContent className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${conn.healthStatus === "healthy" ? "bg-green-100 dark:bg-green-900" : conn.healthStatus === "unhealthy" ? "bg-red-100 dark:bg-red-900" : "bg-gray-100 dark:bg-gray-800"}`}>
                          <Wifi className={`h-5 w-5 ${conn.healthStatus === "healthy" ? "text-green-600" : conn.healthStatus === "unhealthy" ? "text-red-600" : "text-gray-400"}`} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{conn.name}</span>
                            <Badge variant="outline" className="text-xs">{conn.authType}</Badge>
                            <Badge variant={conn.active ? "default" : "secondary"} className="text-xs">
                              {conn.active ? "Active" : "Inactive"}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                            {plugin && <span>Plugin: {plugin.displayName}</span>}
                            {conn.apiBaseUrl && <span>URL: {conn.apiBaseUrl}</span>}
                            <span>Health: {conn.healthStatus || "unknown"}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => handleTestConnection(conn.id)} disabled={testingConnection === conn.id}>
                          {testingConnection === conn.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                          Test
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDeleteConnection(conn.id)}>
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
