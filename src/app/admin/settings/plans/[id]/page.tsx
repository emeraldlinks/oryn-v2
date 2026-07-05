"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { DashboardShell } from "@/components/dashboards/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft, Save, Check, X, Loader2, ToggleLeft, ToggleRight,
} from "lucide-react";

export default function EditPlanPage() {
  const params = useParams();
  const [plan, setPlan] = useState<any>(null);
  const [features, setFeatures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState({ name: "", description: "", price: "", billingCycle: "", trialDays: "", isPopular: false });

  const load = async () => {
    try {
      const [plansRes, featuresRes] = await Promise.all([
        fetch("/api/admin/subscription/plans"),
        fetch(`/api/admin/subscription/plans/${params.id}/features`),
      ]);
      const allPlans = await plansRes.json();
      const p = (allPlans || []).find((pl: any) => String(pl.id) === params.id);
      setPlan(p);
      if (p) {
        setEdit({
          name: p.name || "",
          description: p.description || "",
          price: String(p.price || 0),
          billingCycle: p.billingCycle || "monthly",
          trialDays: String(p.trialDays || 0),
          isPopular: p.isPopular || false,
        });
      }
      setFeatures(await featuresRes.json() || []);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, [params.id]);

  const savePlan = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/subscription/plans/${params.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: edit.name,
          description: edit.description,
          price: Number(edit.price),
          billingCycle: edit.billingCycle,
          trialDays: Number(edit.trialDays),
          isPopular: edit.isPopular,
        }),
      });
      if (res.ok) toast.success("Plan saved");
      else toast.error("Failed to save plan");
    } catch {
      toast.error("Failed to save plan");
    }
    setSaving(false);
  };

  const toggleFeature = async (featureId: number, currentEnabled: boolean) => {
    const res = await fetch(`/api/admin/subscription/plans/${params.id}/features/${featureId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isEnabled: !currentEnabled }),
    });
    if (res.ok) {
      setFeatures((prev: any[]) =>
        prev.map((f: any) => f.id === featureId ? { ...f, isEnabled: !currentEnabled } : f)
      );
      toast.success(`Feature ${!currentEnabled ? "enabled" : "disabled"}`);
    }
  };

  if (loading) {
    return (
      <DashboardShell>
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      </DashboardShell>
    );
  }

  if (!plan) {
    return (
      <DashboardShell>
        <div className="text-center py-12">
          <p className="text-muted-foreground mb-4">Plan not found.</p>
          <Button asChild variant="outline"><Link href="/admin/settings/plans">Back to Plans</Link></Button>
        </div>
      </DashboardShell>
    );
  }

  const enabledCount = features.filter((f: any) => f.isEnabled).length;

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/settings/plans"><ArrowLeft className="w-4 h-4" /></Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{plan.name}</h1>
            <p className="text-sm text-muted-foreground">
              ${plan.price}/{plan.billingCycle} &middot; {enabledCount}/{features.length} features enabled
            </p>
          </div>
        </div>

        {/* Plan Settings */}
        <div className="rounded-xl border p-6 bg-card space-y-4">
          <h3 className="font-semibold">Plan Settings</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-sm font-medium mb-1 block">Plan Name</label>
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Price ($/mo)</label>
              <Input type="number" min="0" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Trial Days</label>
              <Input type="number" min="0" value={edit.trialDays} onChange={(e) => setEdit({ ...edit, trialDays: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Billing Cycle</label>
              <select className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" value={edit.billingCycle} onChange={(e) => setEdit({ ...edit, billingCycle: e.target.value })}>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="one-time">One-time</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={edit.isPopular}
                  onChange={(e) => setEdit({ ...edit, isPopular: e.target.checked })}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm font-medium">Mark as Popular</span>
              </label>
            </div>
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Description</label>
            <Input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          </div>
          <Button onClick={savePlan} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            <Save className="mr-2 h-4 w-4" /> Save Plan Settings
          </Button>
        </div>

        {/* Feature Toggles */}
        <div className="rounded-xl border bg-card">
          <div className="p-6 border-b">
            <h3 className="font-semibold">Feature Toggles</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Toggle features on/off for this plan. Users on this plan get access only to enabled features.
            </p>
          </div>
          <div className="divide-y">
            {features.length === 0 && (
              <div className="p-6 text-sm text-muted-foreground text-center">No features found.</div>
            )}
            {features.map((feat: any) => (
              <div key={feat.id || feat.featureKey} className="flex items-center justify-between p-4 hover:bg-muted/30 transition-colors">
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                    feat.isEnabled
                      ? "bg-green-500 border-green-500"
                      : "border-muted-foreground/30"
                  }`}>
                    {feat.isEnabled && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <div>
                    <div className="text-sm font-medium">{feat.featureName}</div>
                    {feat.description && (
                      <div className="text-xs text-muted-foreground mt-0.5">{feat.description}</div>
                    )}
                    <code className="text-xs text-muted-foreground/60 mt-0.5 block">{feat.featureKey}</code>
                  </div>
                </div>
                <button
                  onClick={() => toggleFeature(feat.id, feat.isEnabled)}
                  className={`relative w-12 h-6 rounded-full transition-colors flex-shrink-0 ${
                    feat.isEnabled ? "bg-blue-600" : "bg-muted-foreground/20"
                  }`}
                >
                  <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                    feat.isEnabled ? "translate-x-6" : "translate-x-0.5"
                  }`} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-muted-foreground">
          <strong>Note:</strong> If a user is on a plan where a feature is disabled, they will not have access to that
          feature even if they had it before. Downgrading or changing plans may affect feature availability.
        </div>
      </div>
    </DashboardShell>
  );
}
