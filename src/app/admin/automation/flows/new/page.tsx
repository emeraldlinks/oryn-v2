"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { Loader2, Zap, Plus, Trash2, ArrowRight, Filter, Clock, Webhook, Puzzle, X } from "lucide-react";

interface Plugin { id: number; name: string; displayName: string; }

interface Step {
  id: string;
  type: "trigger" | "filter" | "action" | "delay";
  label: string;
  pluginId?: number;
  connectionId?: number;
  actionType?: string;
  params?: Record<string, unknown>;
  filters?: { field: string; operator: string; value: string }[];
  delayMinutes?: number;
  continueOnError: boolean;
}

interface Connection { id: number; pluginId: number; name: string; authType: string; }

const FILTER_OPERATORS = [
  { value: "eq", label: "Equals" },
  { value: "neq", label: "Not equals" },
  { value: "contains", label: "Contains" },
  { value: "not_contains", label: "Does not contain" },
  { value: "gt", label: "Greater than" },
  { value: "gte", label: "Greater than or equal" },
  { value: "lt", label: "Less than" },
  { value: "lte", label: "Less than or equal" },
  { value: "in", label: "Is one of" },
  { value: "not_in", label: "Is not one of" },
  { value: "exists", label: "Exists" },
  { value: "not_exists", label: "Does not exist" },
  { value: "matches", label: "Matches regex" },
  { value: "starts_with", label: "Starts with" },
  { value: "ends_with", label: "Ends with" },
];

export default function NewFlowPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [triggerType, setTriggerType] = useState<"webhook" | "polling" | "scheduled">("webhook");
  const [triggerEvent, setTriggerEvent] = useState("");
  const [pollInterval, setPollInterval] = useState(5);
  const [schedule, setSchedule] = useState("5m");
  const [triggerConnectionId, setTriggerConnectionId] = useState<number | undefined>();
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pluginActions, setPluginActions] = useState<Record<number, any[]>>({});

  useEffect(() => {
    fetch("/api/admin/plugins")
      .then((r) => r.json())
      .then((data) => setPlugins(Array.isArray(data) ? data : []))
      .catch(() => {});

    fetch("/api/plugins/connections")
      .then((r) => r.json())
      .then((data) => setConnections(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  async function loadPluginActions(pluginId: number) {
    if (pluginActions[pluginId]) return;
    try {
      const res = await fetch(`/api/admin/plugins/actions?pluginId=${pluginId}`);
      const data = await res.json();
      setPluginActions((prev) => ({ ...prev, [pluginId]: Array.isArray(data) ? data : [] }));
    } catch {}
  }

  function addStep(type: Step["type"]) {
    const newStep: Step = {
      id: `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      label: type === "filter" ? "Filter" : type === "delay" ? "Delay" : "Action",
      continueOnError: false,
      filters: [],
      delayMinutes: 1,
      params: {},
    };
    setSteps((prev) => [...prev, newStep]);
  }

  function updateStep(id: string, data: Partial<Step>) {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...data } : s)));
  }

  function removeStep(id: string) {
    setSteps((prev) => prev.filter((s) => s.id !== id));
  }

  function addFilter(stepId: string) {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === stepId
          ? { ...s, filters: [...(s.filters || []), { field: "", operator: "eq", value: "" }] }
          : s
      )
    );
  }

  function updateFilter(stepId: string, index: number, data: Partial<{ field: string; operator: string; value: string }>) {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === stepId
          ? {
              ...s,
              filters: (s.filters || []).map((f, i) => (i === index ? { ...f, ...data } : f)),
            }
          : s
      )
    );
  }

  function removeFilter(stepId: string, index: number) {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === stepId
          ? { ...s, filters: (s.filters || []).filter((_, i) => i !== index) }
          : s
      )
    );
  }

  async function handleSave() {
    if (!name.trim()) { setError("Flow name is required"); return; }

    const stepsWithPlugins = steps.filter((s) => s.type === "action");
    for (const step of stepsWithPlugins) {
      if (!step.pluginId) { setError(`Step "${step.label}" needs a plugin selected`); return; }
      if (!step.actionType) { setError(`Step "${step.label}" needs an action selected`); return; }
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/automation/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          triggerType,
          triggerConfig: triggerType === "webhook"
            ? { event: triggerEvent }
            : triggerType === "polling"
            ? { pollInterval, connectionId: triggerConnectionId }
            : { schedule },
          steps,
          active: true,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create flow");
      }

      const workflow = await res.json();
      router.push(`/admin/automation/flows/${workflow.id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const pluginMap = new Map(plugins.map((p) => [p.id, p]));
  const connsForPlugin = (pluginId: number) => connections.filter((c) => c.pluginId === pluginId);

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <Zap className="h-8 w-8 text-amber-500" />
        <h1 className="text-2xl font-bold">Create Flow</h1>
      </div>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      <Card>
        <CardHeader><CardTitle>Flow Name</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Input placeholder="e.g. Notify sales team on new contact" value={name} onChange={(e) => setName(e.target.value)} />
          <Input placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-amber-500">
        <CardHeader><CardTitle className="flex items-center gap-2"><Zap className="h-5 w-5 text-amber-500" /> 1. Trigger</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-3">
            {(["webhook", "polling", "scheduled"] as const).map((type) => (
              <Button key={type} variant={triggerType === type ? "default" : "outline"} onClick={() => setTriggerType(type)}>
                {type === "webhook" ? <Webhook className="mr-2 h-4 w-4" /> : <Clock className="mr-2 h-4 w-4" />}
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </Button>
            ))}
          </div>

          {triggerType === "webhook" && (
            <div>
              <Label>Event Type</Label>
              <Input value={triggerEvent} onChange={(e) => setTriggerEvent(e.target.value)} placeholder="e.g. github:push, stripe:invoice.paid" />
              <p className="text-xs text-muted-foreground mt-1">
                External services will POST to: <code className="bg-muted px-1 rounded">/api/plugins/webhooks/receive?type={triggerEvent || "{event}"}</code>
              </p>
            </div>
          )}

          {triggerType === "polling" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Plugin</Label>
                <select className="w-full p-2 border rounded-md" value={triggerConnectionId || ""}
                  onChange={(e) => setTriggerConnectionId(e.target.value ? Number(e.target.value) : undefined)}>
                  <option value="">Select connection (optional)</option>
                  {connections.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({pluginMap.get(c.pluginId)?.displayName || `ID: ${c.pluginId}`})</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Poll Interval (minutes)</Label>
                <Input type="number" min={1} value={pollInterval} onChange={(e) => setPollInterval(Number(e.target.value))} />
              </div>
            </div>
          )}

          {triggerType === "scheduled" && (
            <div>
              <Label>Schedule</Label>
              <Input value={schedule} onChange={(e) => setSchedule(e.target.value)} placeholder="5m, 1h, PT30M" />
              <p className="text-xs text-muted-foreground mt-1">
                Use formats like: <code className="bg-muted px-1 rounded">5m</code> (5 minutes), <code className="bg-muted px-1 rounded">1h</code> (1 hour), <code className="bg-muted px-1 rounded">PT30M</code> (ISO 8601)
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <ArrowRight className="h-5 w-5 text-muted-foreground" />
            2. Steps
          </h2>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => addStep("filter")}>
              <Filter className="mr-1 h-4 w-4" /> Add Filter
            </Button>
            <Button variant="outline" size="sm" onClick={() => addStep("action")}>
              <Plus className="mr-1 h-4 w-4" /> Add Action
            </Button>
            <Button variant="outline" size="sm" onClick={() => addStep("delay")}>
              <Clock className="mr-1 h-4 w-4" /> Add Delay
            </Button>
          </div>
        </div>

        {steps.length === 0 && (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-muted-foreground">
              <ArrowRight className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">Add filters, actions, or delays to your workflow.</p>
              <p className="text-xs mt-1">Actions run in order when the trigger fires.</p>
            </CardContent>
          </Card>
        )}

        {steps.map((step, index) => (
          <Card key={step.id} className={`border-l-4 ${
            step.type === "filter" ? "border-l-blue-500" :
            step.type === "delay" ? "border-l-purple-500" :
            "border-l-green-500"
          }`}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Badge>{index + 1}</Badge>
                  <Badge variant={step.type === "filter" ? "default" : step.type === "delay" ? "secondary" : "outline"}>
                    {step.type}
                  </Badge>
                  <Input
                    className="w-48 h-8 text-sm"
                    value={step.label}
                    onChange={(e) => updateStep(step.id, { label: e.target.value })}
                    placeholder="Step label"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-xs">
                    <Switch checked={step.continueOnError} onCheckedChange={(v) => updateStep(step.id, { continueOnError: v })} />
                    Continue on error
                  </label>
                  <Button variant="ghost" size="sm" onClick={() => removeStep(step.id)}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>

              {step.type === "action" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Plugin</Label>
                    <select className="w-full p-2 border rounded-md" value={step.pluginId || ""}
                      onChange={(e) => {
                        const pid = Number(e.target.value);
                        updateStep(step.id, { pluginId: pid, actionType: undefined });
                        if (pid) loadPluginActions(pid);
                      }}>
                      <option value="">Select plugin...</option>
                      {plugins.filter((p) => p.status === "active").map((p) => (
                        <option key={p.id} value={p.id}>{p.displayName}</option>
                      ))}
                    </select>
                  </div>
                  {step.pluginId && (
                    <div>
                      <Label>Action</Label>
                      <select className="w-full p-2 border rounded-md" value={step.actionType || ""}
                        onChange={(e) => updateStep(step.id, { actionType: e.target.value })}>
                        <option value="">Select action...</option>
                        {(pluginActions[step.pluginId] || []).map((a: any) => (
                          <option key={a.id} value={a.actionType}>{a.displayName}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {step.pluginId && connsForPlugin(step.pluginId).length > 0 && (
                    <div>
                      <Label>Connection</Label>
                      <select className="w-full p-2 border rounded-md" value={step.connectionId || ""}
                        onChange={(e) => updateStep(step.id, { connectionId: e.target.value ? Number(e.target.value) : undefined })}>
                        <option value="">Auto (no auth)</option>
                        {connsForPlugin(step.pluginId).map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {step.type === "filter" && (
                <div className="space-y-2">
                  {(step.filters || []).map((f, fi) => (
                    <div key={fi} className="flex items-center gap-2">
                      <Input
                        className="w-40 h-8 text-sm"
                        placeholder="Field name"
                        value={f.field}
                        onChange={(e) => updateFilter(step.id, fi, { field: e.target.value })}
                      />
                      <select className="p-1.5 border rounded-md text-sm h-8" value={f.operator}
                        onChange={(e) => updateFilter(step.id, fi, { operator: e.target.value })}>
                        {FILTER_OPERATORS.map((op) => (
                          <option key={op.value} value={op.value}>{op.label}</option>
                        ))}
                      </select>
                      <Input
                        className="w-40 h-8 text-sm"
                        placeholder="Value"
                        value={f.value}
                        onChange={(e) => updateFilter(step.id, fi, { value: e.target.value })}
                      />
                      <Button variant="ghost" size="sm" onClick={() => removeFilter(step.id, fi)}>
                        <X className="h-3 w-3 text-red-500" />
                      </Button>
                    </div>
                  ))}
                  <Button variant="ghost" size="sm" onClick={() => addFilter(step.id)}>
                    <Plus className="mr-1 h-3 w-3" /> Add Condition
                  </Button>
                </div>
              )}

              {step.type === "delay" && (
                <div>
                  <Label>Delay (minutes)</Label>
                  <Input type="number" min={1} className="w-32" value={step.delayMinutes || 1}
                    onChange={(e) => updateStep(step.id, { delayMinutes: Number(e.target.value) })} />
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex justify-end gap-3 pt-4">
        <Button variant="outline" onClick={() => router.back()}>Cancel</Button>
        <Button onClick={handleSave} disabled={saving || !name.trim()}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          <Zap className="mr-2 h-4 w-4" />
          Create Flow
        </Button>
      </div>
    </div>
  );
}
