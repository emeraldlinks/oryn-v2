"use client";

import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboards/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import {
  Plus, Settings, Check, X, Loader2, DollarSign,
} from "lucide-react";

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [newPlan, setNewPlan] = useState({ name: "", description: "", price: "0", billingCycle: "monthly", trialDays: "14" });
  const [creating, setCreating] = useState(false);

  const load = async () => {
    try {
      const res = await fetch("/api/admin/subscription/plans");
      if (res.ok) setPlans(await res.json());
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const createPlan = async () => {
    if (!newPlan.name) { toast.error("Plan name is required"); return; }
    setCreating(true);
    try {
      const res = await fetch("/api/admin/subscription/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newPlan,
          price: Number(newPlan.price),
          trialDays: Number(newPlan.trialDays),
        }),
      });
      if (res.ok) {
        toast.success("Plan created with all features");
        setShowNew(false);
        setNewPlan({ name: "", description: "", price: "0", billingCycle: "monthly", trialDays: "14" });
        load();
      } else {
        const d = await res.json();
        toast.error(d.error || "Failed to create");
      }
    } catch {
      toast.error("Failed to create plan");
    }
    setCreating(false);
  };

  const toggleActive = async (id: number, active: boolean) => {
    await fetch(`/api/admin/subscription/plans/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !active }),
    });
    load();
    toast.success(`Plan ${!active ? "activated" : "deactivated"}`);
  };

  const deletePlan = async (id: number) => {
    if (!confirm("Delete this plan? This cannot be undone.")) return;
    await fetch(`/api/admin/subscription/plans/${id}`, { method: "DELETE" });
    load();
    toast.success("Plan deleted");
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Pricing Plans</h1>
            <p className="text-muted-foreground">Manage subscription plans and feature toggles</p>
          </div>
          <Button onClick={() => setShowNew(!showNew)}>
            <Plus className="mr-2 h-4 w-4" /> New Plan
          </Button>
        </div>

        {showNew && (
          <div className="rounded-xl border p-6 bg-card space-y-4">
            <h3 className="font-semibold">Create Plan</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-medium mb-1 block">Plan Name</label>
                <Input placeholder="Professional" value={newPlan.name} onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Price ($/mo)</label>
                <Input type="number" min="0" value={newPlan.price} onChange={(e) => setNewPlan({ ...newPlan, price: e.target.value })} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Trial Days</label>
                <Input type="number" min="0" value={newPlan.trialDays} onChange={(e) => setNewPlan({ ...newPlan, trialDays: e.target.value })} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Billing</label>
                <select className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" value={newPlan.billingCycle} onChange={(e) => setNewPlan({ ...newPlan, billingCycle: e.target.value })}>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="one-time">One-time</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Description</label>
              <Input placeholder="For growing teams..." value={newPlan.description} onChange={(e) => setNewPlan({ ...newPlan, description: e.target.value })} />
            </div>
            <div className="flex gap-2">
              <Button onClick={createPlan} disabled={creating}>
                {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Plan
              </Button>
              <Button variant="ghost" onClick={() => setShowNew(false)}>Cancel</Button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
        ) : plans.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">No plans yet. Create your first pricing plan.</div>
        ) : (
          <div className="space-y-4">
            {plans.map((plan: any) => (
              <div key={plan.id} className="rounded-xl border p-6 bg-card">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold">{plan.name}</h3>
                      <Badge variant={plan.active ? "default" : "secondary"}>{plan.active ? "Active" : "Inactive"}</Badge>
                      {plan.isPopular && <Badge variant="outline" className="text-blue-600 border-blue-200">Popular</Badge>}
                      {plan.price === 0 && <Badge variant="outline" className="text-green-600 border-green-200">Free</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">{plan.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/admin/settings/plans/${plan.id}`}><Settings className="w-4 h-4 mr-1" /> Features</Link>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => toggleActive(plan.id, plan.active)}>
                      {plan.active ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                      {plan.active ? "Deactivate" : "Activate"}
                    </Button>
                    <Button variant="outline" size="sm" className="text-red-500 border-red-200 hover:bg-red-50 hover:text-red-600" onClick={() => deletePlan(plan.id)}>
                      Delete
                    </Button>
                  </div>
                </div>
                <div className="flex items-center gap-6 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1"><DollarSign className="w-3 h-3" /> ${plan.price}/{plan.billingCycle}</span>
                  <span>Sort: {plan.sortOrder}</span>
                  <span>Trial: {plan.trialDays}d</span>
                  <span>Currency: {plan.currency || "USD"}</span>
                </div>
                {/* Mini feature preview */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {(plan.planFeatures || []).filter((f: any) => f.isEnabled).slice(0, 10).map((f: any) => (
                    <Badge key={f.featureKey} variant="outline" className="bg-green-50 text-green-700 border-green-200 text-xs">
                      <Check className="w-3 h-3 mr-1" /> {f.featureName}
                    </Badge>
                  ))}
                  {(plan.planFeatures || []).filter((f: any) => !f.isEnabled).length > 0 && (
                    <span className="text-xs text-muted-foreground self-center">
                      +{(plan.planFeatures || []).filter((f: any) => !f.isEnabled).length} disabled
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
