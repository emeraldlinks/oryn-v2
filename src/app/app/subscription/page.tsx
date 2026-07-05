"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, CreditCard, Calendar, Clock, AlertCircle, Loader2, ArrowRight, XCircle } from "lucide-react";

export default function AppSubscriptionPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/subscription/my");
      if (res.status === 401) { router.push("/login"); return; }
      const d = await res.json();
      setData(d);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, [router]);

  const handleCancel = async () => {
    if (!confirm("Are you sure you want to cancel your subscription?")) return;
    setCancelling(true);
    try {
      await fetch("/api/subscription/cancel", { method: "POST" });
      await load();
    } catch {}
    setCancelling(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-blue-50/30 to-indigo-50/30 py-16 px-4">
      <div className="max-w-3xl mx-auto">
        {searchParams.get("success") === "true" && (
          <div className="mb-8 p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm flex items-center gap-2">
            <Check className="w-5 h-5 flex-shrink-0" />
            Subscription activated successfully! Welcome aboard.
          </div>
        )}

        <h1 className="text-3xl font-bold text-foreground mb-8">Subscription</h1>

        {!data || !data.subscription ? (
          <Card>
            <CardHeader>
              <CardTitle>No Active Subscription</CardTitle>
              <CardDescription>Choose a plan to get started with Oryn's full features.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/pricing">View Plans <ArrowRight className="ml-2 w-4 h-4" /></Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Current plan */}
            <Card className="border-2 border-blue-200 shadow-lg">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-xl">{data.plan?.name || "Current Plan"}</CardTitle>
                    <CardDescription>{data.plan?.description}</CardDescription>
                  </div>
                  <Badge className={
                    data.subscription.status === "active" ? "bg-green-500" :
                    data.subscription.status === "trialing" ? "bg-blue-500" : "bg-gray-500"
                  }>
                    {data.subscription.status === "trialing" ? "Trial" : data.subscription.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CreditCard className="w-4 h-4" />
                  ${data.subscription.amount}/{data.plan?.billingCycle || "month"}
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="w-4 h-4" />
                  Started: {new Date(data.subscription.startDate).toLocaleDateString()}
                </div>
                {data.subscription.nextBillingDate && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="w-4 h-4" />
                    Next billing: {new Date(data.subscription.nextBillingDate).toLocaleDateString()}
                  </div>
                )}
                {data.subscription.cancelledAt && (
                  <div className="flex items-center gap-2 text-sm text-amber-600">
                    <AlertCircle className="w-4 h-4" />
                    Cancelled on: {new Date(data.subscription.cancelledAt).toLocaleDateString()}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Features */}
            {data.features && data.features.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Included Features</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {data.features.map((f: any) => (
                      <div key={f.featureKey} className="flex items-start gap-2 text-sm">
                        <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-green-500" />
                        <span>{f.featureName}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Actions */}
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="outline">
                <Link href="/pricing">Change Plan</Link>
              </Button>
              <Button
                variant="outline"
                className="text-red-500 border-red-200 hover:bg-red-50 hover:text-red-600"
                onClick={handleCancel}
                disabled={cancelling || data.subscription.status === "cancelled"}
              >
                {cancelling ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <XCircle className="w-4 h-4 mr-1" />}
                Cancel Subscription
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
