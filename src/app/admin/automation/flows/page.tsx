"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { Loader2, Zap, Plus, Play, Pause, Trash2, Clock, Activity, ArrowRight, GitBranch } from "lucide-react";

interface Workflow {
  id: number; name: string; description?: string; triggerType: string;
  triggerConfig: any; steps: any[]; active: boolean; runCount: number;
  failureCount: number; lastRunAt?: string; lastError?: string; status?: string;
  createdAt: string;
}

export default function FlowsPage() {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState<number | null>(null);

  useEffect(() => { loadWorkflows(); }, []);

  async function loadWorkflows() {
    try {
      const res = await fetch("/api/automation/workflows?template=false");
      const data = await res.json();
      setWorkflows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function toggleWorkflow(wf: Workflow) {
    setToggling(wf.id);
    try {
      await fetch("/api/automation/workflows", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: wf.id, active: !wf.active }),
      });
      await loadWorkflows();
    } catch {}
    finally { setToggling(null); }
  }

  async function deleteWorkflow(id: number) {
    if (!confirm("Delete this workflow? All run history will be preserved.")) return;
    try {
      await fetch(`/api/automation/workflows?id=${id}`, { method: "DELETE" });
      await loadWorkflows();
    } catch {}
  }

  const triggerIcons: Record<string, any> = {
    webhook: Activity, polling: Clock, scheduled: Clock,
    "contact.created": GitBranch, "deal.stage_changed": GitBranch,
    "ticket.created": Activity,
  };

  const triggerLabels: Record<string, string> = {
    webhook: "Webhook", polling: "Polling", scheduled: "Scheduled",
    "contact.created": "Contact Created", "deal.stage_changed": "Deal Stage Changed",
    "ticket.created": "Ticket Created",
  };

  const stepCount = (wf: Workflow) => {
    const steps = wf.steps || [];
    const actions = steps.filter((s) => s.type === "action");
    const filters = steps.filter((s) => s.type === "filter");
    return `${actions.length} actions, ${filters.length} filters`;
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Loader2 className="h-8 w-8 animate-spin" />
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Zap className="h-8 w-8 text-amber-500" />
          <div>
            <h1 className="text-2xl font-bold">Flows (Workflows)</h1>
            <p className="text-sm text-muted-foreground">
              {workflows.filter((w) => w.active).length} active · {workflows.length} total
            </p>
          </div>
        </div>
        <Button onClick={() => router.push("/admin/automation/flows/new")}>
          <Plus className="mr-2 h-4 w-4" />
          Create Flow
        </Button>
      </div>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {workflows.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            <Zap className="h-16 w-16 mx-auto mb-4 opacity-20" />
            <h2 className="text-xl font-semibold mb-2">No flows yet</h2>
            <p className="text-sm mb-6 max-w-md mx-auto">
              Flows are automated workflows that connect plugins together. Create a Flow that
              triggers on an event, applies filters, and runs actions across your connected services.
            </p>
            <Button onClick={() => router.push("/admin/automation/flows/new")}>
              <Plus className="mr-2 h-4 w-4" />
              Create your first Flow
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {workflows.map((wf) => {
            const TriggerIcon = triggerIcons[wf.triggerType] || Activity;
            return (
              <Card key={wf.id} className="hover:border-amber-300 dark:hover:border-amber-700 transition-colors cursor-pointer"
                onClick={() => router.push(`/admin/automation/flows/${wf.id}`)}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-4">
                      <div className={`p-2.5 rounded-lg ${wf.active ? "bg-amber-100 dark:bg-amber-900" : "bg-gray-100 dark:bg-gray-800"}`}>
                        <TriggerIcon className={`h-6 w-6 ${wf.active ? "text-amber-600 dark:text-amber-300" : "text-gray-400"}`} />
                      </div>
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 className="font-semibold text-lg">{wf.name}</h3>
                          <Badge variant={wf.active ? "default" : "secondary"} className="text-xs">
                            {wf.active ? "Active" : "Inactive"}
                          </Badge>
                          {wf.status && wf.status !== "active" && (
                            <Badge variant="outline" className="text-xs">{wf.status}</Badge>
                          )}
                        </div>
                        {wf.description && (
                          <p className="text-sm text-muted-foreground mt-1">{wf.description}</p>
                        )}
                        <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Activity className="h-3 w-3" />
                            {triggerLabels[wf.triggerType] || wf.triggerType}
                          </span>
                          <span className="flex items-center gap-1">
                            <ArrowRight className="h-3 w-3" />
                            {stepCount(wf)}
                          </span>
                          <span>{wf.runCount} runs</span>
                          {wf.failureCount > 0 && (
                            <span className="text-red-500">{wf.failureCount} failures</span>
                          )}
                          {wf.lastRunAt && (
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {new Date(wf.lastRunAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                        {wf.lastError && (
                          <p className="text-xs text-red-500 mt-1">Error: {wf.lastError}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <Switch
                        checked={wf.active}
                        onCheckedChange={() => toggleWorkflow(wf)}
                        disabled={toggling === wf.id}
                      />
                      <Button variant="ghost" size="sm" onClick={() => deleteWorkflow(wf.id)}>
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
