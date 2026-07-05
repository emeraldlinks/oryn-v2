"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, ArrowLeft, Loader2, ArrowRight } from "lucide-react";

export default function SubscribePage() {
  const params = useParams();
  const router = useRouter();
  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/subscription/plans");
        const plans = await res.json();
        const found = (plans || []).find((p: any) => String(p.id) === params.planId);
        setPlan(found);
      } catch {}
      setLoading(false);
    }
    load();
  }, [params.planId]);

  const handleSubscribe = async () => {
    setSubscribing(true);
    setError("");
    try {
      const res = await fetch("/api/subscription/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Subscription failed");
      } else if (data.free) {
        router.push("/app/subscription?success=true");
      } else if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      }
    } catch {
      setError("Something went wrong. Please try again.");
    }
    setSubscribing(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Plan not found.</p>
        <Button asChild variant="outline"><Link href="/pricing">Back to Pricing</Link></Button>
      </div>
    );
  }

  const enabledFeatures = (plan.planFeatures || []).filter((f: any) => f.isEnabled);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-blue-50/30 to-indigo-50/30 py-16 px-4">
      <div className="max-w-2xl mx-auto">
        <Button asChild variant="ghost" size="sm" className="mb-8">
          <Link href="/pricing"><ArrowLeft className="w-4 h-4 mr-1" /> Back to Pricing</Link>
        </Button>

        <Card className="border-2 shadow-xl">
          <CardHeader className="text-center pb-0">
            <CardTitle className="text-2xl">{plan.name}</CardTitle>
            <CardDescription>{plan.description}</CardDescription>
            <div className="mt-4">
              <span className="text-5xl font-bold text-foreground">${plan.price}</span>
              <span className="text-muted-foreground">/month</span>
            </div>
            {plan.trialDays > 0 && (
              <p className="text-sm text-muted-foreground mt-2">
                {plan.trialDays}-day free trial. Cancel anytime.
              </p>
            )}
          </CardHeader>
          <CardContent className="pt-6">
            {enabledFeatures.length > 0 && (
              <>
                <h4 className="text-sm font-semibold text-foreground mb-3">What&apos;s included:</h4>
                <ul className="space-y-2">
                  {enabledFeatures.map((f: any) => (
                    <li key={f.featureKey} className="flex items-start gap-2 text-sm">
                      <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-green-500" />
                      <span>{f.featureName}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
          <CardFooter className="flex-col gap-3">
            {error && <p className="text-sm text-red-500">{error}</p>}
            <Button
              className="w-full h-12 text-base"
              onClick={handleSubscribe}
              disabled={subscribing}
            >
              {subscribing ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing...</>
              ) : (
                <>{plan.price === 0 ? "Start Free" : `Subscribe to ${plan.name}`} <ArrowRight className="ml-2 w-4 h-4" /></>
              )}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              Secure payment via Paystack. {plan.price > 0 ? "You won't be charged until the trial ends." : "No payment required."}
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
