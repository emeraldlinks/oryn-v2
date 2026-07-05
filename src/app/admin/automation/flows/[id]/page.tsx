"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Zap, Play, Clock, Activity, CheckCircle, XCircle, ArrowRight, Trash2 } from "lucide-react";

interface Workflow {
  id: number; name: string; description?: string; triggerType: string;
  triggerConfig: any; steps: any[]; errorConfig?: any; active: boolean;
  runCount: number; failureCount: number; lastRunAt?: string; lastError?: string;
  status?: string; createdAt: string;
}

interface Run {
  id: number; status: string; runType: string; triggerType?: string;
  startedAt?: string; completedAt?: string; isTest: boolean;
  error?: any; attemptCount: number;
}

export default function FlowDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  useEffect(() => { loadAll(); }, [id]);

  async function loadAll() {
    try {
      const [wfRes, runsRes] = await Promise.all([
        fetch(`/api/automation/workflows`),
        fetch(`/api/automation/runs?workflowId=${id}&limit=20`),
      ]);
      const wfs = await wfRes.json();
      const wf = Array.isArray(wfs) ? wfs.find((w: any) => String(w.id) === id) : null;
      if (!wf) { setError("Workflow not found"); return; }
      setWorkflow(wf);

      const runsData = await runsRes.json();
      setRuns(runsData.runs || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const res = await fetch(`/api/automation/workflows/${id}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: { test: true, triggeredAt: new Date().toISOString() } }),
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error); }
      const result = await res.json();
      setTestResult(result);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTesting(false);
    }
  }

  async function handleToggle() {
    if (!workflow) return;
    try {
      await fetch("/api/automation/workflows", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: workflow.id, active: !workflow.active }),
      });
      await loadAll();
    } catch {}
  }

  async function handleDelete() {
    if (!confirm("Delete this workflow?")) return;
    try {
      await fetch(`/api/automation/workflows?id=${id}`, { method: "DELETE" });
      router.push("/admin/automation/flows");
    } catch {}
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Loader2 className="h-8 w-8 animate-spin" />
    </div>
  );

  if (!workflow) return (
    <div className="p-6 text-center text-muted-foreground">
      <Zap className="h-12 w-12 mx-auto mb-4 opacity-30" />
      <p>Workflow not found</p>
    </div>
  );

  const steps = workflow.steps || [];

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Zap className="h-8 w-8 text-amber-500" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold">{workflow.name}</h1>
              <Badge variant={workflow.active ? "default" : "secondary"}>
                {workflow.active ? "Active" : "Inactive"}
              </Badge>
            </div>
            {workflow.description && (
              <p className="text-sm text-muted-foreground">{workflow.description}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={workflow.active} onCheckedChange={handleToggle} />
          <Button variant="outline" onClick={handleTest} disabled={testing}>
            {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
            Test
          </Button>
          <Button variant="destructive" size="sm" onClick={handleDelete}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {testResult && (
        <Alert className={testResult.status === "success" ? "border-green-500 bg-green-50" : "border-red-500 bg-red-50"}>
          <AlertDescription>
            <div className="flex items-center gap-2 font-medium mb-1">
              {testResult.status === "success" ? <CheckCircle className="h-4 w-4 text-green-500" /> : <XCircle className="h-4 w-4 text-red-500" />}
              Test {testResult.status} — {testResult.totalDuration}ms
            </div>
            <div className="text-sm space-y-1">
              {testResult.steps?.map((s: any) => (
                <div key={s.stepId} className="flex items-center gap-2">
                  <Badge variant={s.status === "success" ? "default" : s.status === "failed" ? "destructive" : "secondary"} className="text-xs">{s.status}</Badge>
                  <span>{s.stepLabel}</span>
                  <span className="text-xs text-muted-foreground">({s.duration}ms)</span>
                </div>
              ))}
            </div>
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="steps">
        <TabsList>
          <TabsTrigger value="steps">Steps ({steps.length})</TabsTrigger>
          <TabsTrigger value="runs">Run History ({runs.length})</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="steps" className="space-y-2">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3 text-sm">
                <Badge>Trigger</Badge>
                <span className="font-medium capitalize">{workflow.triggerType}</span>
                <span className="text-muted-foreground">
                  {workflow.triggerType === "webhook"
                    ? `Event: ${workflow.triggerConfig?.event || "N/A"}`
                    : workflow.triggerType === "polling"
                    ? `Poll every ${workflow.triggerConfig?.pollInterval || 5}m`
                    : `Schedule: ${workflow.triggerConfig?.schedule || "N/A"}`}
                </span>
              </div>
            </CardContent>
          </Card>

          {steps.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-6 text-center text-muted-foreground">
                <p className="text-sm">No steps configured. This workflow does nothing when triggered.</p>
              </CardContent>
            </Card>
          ) : (
            steps.map((step: any, index: number) => (
              <Card key={step.id || index} className={`border-l-4 ${
                step.type === "filter" ? "border-l-blue-500" :
                step.type === "delay" ? "border-l-purple-500" :
                "border-l-green-500"
              }`}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Badge variant="outline">{index + 1}</Badge>
                    <Badge>{step.type}</Badge>
                    <span className="font-medium">{step.label}</span>
                    {step.type === "action" && step.actionType && (
                      <span className="text-sm text-muted-foreground">{step.actionType}</span>
                    )}
                    {step.type === "filter" && step.filters?.length > 0 && (
                      <span className="text-xs text-muted-foreground">{step.filters.length} condition(s)</span>
                    )}
                    {step.type === "delay" && (
                      <span className="text-sm text-muted-foreground">{step.delayMinutes || 1} min(s)</span>
                    )}
                  </div>
                  <Badge variant="secondary" className="text-xs">
                    {step.continueOnError ? "Continue on error" : "Stop on error"}
                  </Badge>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="runs" className="space-y-3">
          {runs.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                <Activity className="h-8 w-8 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No runs yet. Activate the workflow or run a test.</p>
              </CardContent>
            </Card>
          ) : (
            runs.map((run) => (
              <Card key={run.id}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Badge variant={
                      run.status === "success" ? "default" :
                      run.status === "failed" ? "destructive" :
                      run.status === "running" ? "secondary" : "outline"
                    }>
                      {run.status}
                    </Badge>
                    <span className="text-sm">{run.runType}</span>
                    {run.isTest && <Badge variant="secondary" className="text-xs">Test</Badge>}
                    {run.attemptCount > 1 && <span className="text-xs text-muted-foreground">{run.attemptCount} attempts</span>}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {run.startedAt && new Date(run.startedAt).toLocaleString()}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="settings" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Error Handling</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Retry on failure</Label>
                <Switch checked={workflow.errorConfig?.retryOnFailure || false} />
              </div>
              <div>
                <Label>Max retries</Label>
                <Input type="number" className="w-32" value={workflow.errorConfig?.maxRetries || 0} disabled />
              </div>
              <div className="text-xs text-muted-foreground">
                <p>Configure error handling in the workflow builder.</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Webhook URL</CardTitle></CardHeader>
            <CardContent>
              {workflow.triggerType === "webhook" && workflow.triggerConfig?.event ? (
                <div>
                  <code className="block p-3 bg-muted rounded text-sm break-all">
                    {typeof window !== "undefined" && `${window.location.origin}/api/plugins/webhooks/receive?workspace_id=SELF&type=${workflow.triggerConfig.event}`}
                  </code>
                  <p className="text-xs text-muted-foreground mt-2">
                    Configure this URL in your external service (GitHub, Stripe, etc.) to trigger this workflow.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Not a webhook-triggered workflow.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
