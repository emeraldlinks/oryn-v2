"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Activity, Clock, CheckCircle, XCircle, RefreshCw } from "lucide-react";

interface Run {
  id: number; workspaceId: number; workflowId?: number; runType: string;
  triggerType?: string; actionType?: string; pluginId?: number;
  status: string; attemptCount: number; isTest: boolean;
  startedAt?: string; completedAt?: string; error?: any;
}

export default function AutomationRunsPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("");

  useEffect(() => { loadRuns(); }, [statusFilter]);

  async function loadRuns() {
    try {
      const query = statusFilter ? `?status=${statusFilter}` : "";
      const res = await fetch(`/api/automation/runs${query}`);
      const data = await res.json();
      setRuns(data.runs || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Loader2 className="h-8 w-8 animate-spin" />
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Activity className="h-8 w-8 text-blue-500" />
          <h1 className="text-2xl font-bold">Automation Runs</h1>
        </div>
        <div className="flex items-center gap-2">
          <select className="p-2 border rounded-md text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="running">Running</option>
            <option value="pending">Pending</option>
            <option value="skipped">Skipped</option>
          </select>
          <Button variant="outline" size="sm" onClick={loadRuns}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {runs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <Activity className="h-12 w-12 mx-auto mb-4 opacity-30" />
            <p className="text-lg font-medium">No runs yet</p>
            <p className="text-sm">Runs appear here when workflows execute.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {runs.map((run) => (
            <Card key={run.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-1.5 rounded-full ${
                      run.status === "success" ? "bg-green-100" :
                      run.status === "failed" ? "bg-red-100" :
                      run.status === "running" ? "bg-blue-100" :
                      "bg-gray-100"
                    }`}>
                      {run.status === "success" ? <CheckCircle className="h-4 w-4 text-green-600" /> :
                       run.status === "failed" ? <XCircle className="h-4 w-4 text-red-600" /> :
                       run.status === "running" ? <Loader2 className="h-4 w-4 text-blue-600 animate-spin" /> :
                       <Clock className="h-4 w-4 text-gray-400" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant={
                          run.status === "success" ? "default" :
                          run.status === "failed" ? "destructive" :
                          run.status === "running" ? "secondary" : "outline"
                        }>
                          {run.status}
                        </Badge>
                        <span className="text-sm font-medium capitalize">{run.runType}</span>
                        {run.triggerType && <span className="text-xs text-muted-foreground">{run.triggerType}</span>}
                        {run.isTest && <Badge variant="secondary" className="text-xs">Test</Badge>}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                        {run.startedAt && <span>{new Date(run.startedAt).toLocaleString()}</span>}
                        {run.completedAt && <span>→ {new Date(run.completedAt).toLocaleString()}</span>}
                        {run.attemptCount > 1 && <span>{run.attemptCount} attempt(s)</span>}
                      </div>
                    </div>
                  </div>
                  {run.error && (
                    <div className="text-xs text-red-500 max-w-xs truncate">{run.error.message}</div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
