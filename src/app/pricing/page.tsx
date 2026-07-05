"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X as XIcon, ArrowRight, Menu, X, ChevronDown } from "lucide-react";
import { ALL_FEATURES } from "@/lib/plan-features";

export default function PricingPage() {
  const [plans, setPlans] = useState<any[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedPlan, setExpandedPlan] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    fetch("/api/subscription/plans").then(r => r.json()).then(d => setPlans(d || [])).catch(() => {});
  }, []);

  const displayPlans = plans.length > 0 ? plans : [
    {
      id: 0, name: "Starter", price: 0, description: "For small teams getting started", isPopular: false, currency: "USD",
      planFeatures: ALL_FEATURES.map(f => ({ ...f, isEnabled: ["unlimited_contacts", "email_campaigns", "ai_assistant", "file_storage", "client_portal"].includes(f.key) })),
      trialDays: 14,
    },
    {
      id: 0, name: "Professional", price: 29, description: "For growing teams", isPopular: true, currency: "USD",
      planFeatures: ALL_FEATURES.map(f => ({ ...f, isEnabled: ["unlimited_contacts", "unlimited_deals", "email_campaigns", "ai_assistant", "whatsapp_integration", "project_management", "automation_workflows", "api_access", "file_storage", "client_portal", "payment_integration", "mcp_server", "multiple_users"].includes(f.key) })),
      trialDays: 14,
    },
    {
      id: 0, name: "Enterprise", price: 99, description: "For large organizations", isPopular: false, currency: "USD",
      planFeatures: ALL_FEATURES.map(f => ({ ...f, isEnabled: true })),
      trialDays: 14,
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-blue-50/30 to-indigo-50/30">
      <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${scrolled ? "bg-white/80 backdrop-blur-xl border-b shadow-sm" : "bg-transparent"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold text-foreground">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white text-sm font-bold">O</div>
            Oryn
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
            <Link href="/" className="hover:text-foreground transition-colors">Home</Link>
            <span className="text-foreground font-semibold">Pricing</span>
            <Link href="/login" className="hover:text-foreground transition-colors">Sign In</Link>
            <Button asChild size="sm">
              <Link href="/register">Get Started</Link>
            </Button>
          </nav>
          <button className="md:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      <section className="pt-32 pb-20 px-4">
        <div className="max-w-7xl mx-auto text-center mb-16">
          <Badge variant="outline" className="mb-4 px-4 py-1 text-sm bg-white/50 backdrop-blur-sm">Pricing</Badge>
          <h1 className="text-4xl sm:text-5xl font-bold text-foreground mb-4">Simple, Transparent Pricing</h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">
            No hidden fees. No surprises. Start free and upgrade when you need more.
          </p>
        </div>

        {/* Plan Cards */}
        <div className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto mb-16">
          {displayPlans.map((plan: any, idx: number) => (
            <div key={idx} className={`relative p-8 rounded-2xl border transition-all duration-300 ${
              plan.isPopular
                ? "bg-white border-blue-200 shadow-xl shadow-blue-600/10 md:scale-[1.03] z-10"
                : "bg-white/60 backdrop-blur-sm border hover:shadow-lg hover:bg-white/80"
            }`}>
              {plan.isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-semibold whitespace-nowrap">
                  Most Popular
                </div>
              )}
              <h3 className="text-xl font-bold text-foreground mb-1">{plan.name}</h3>
              <p className="text-sm text-muted-foreground mb-4">{plan.description}</p>
              <div className="mb-4">
                <span className="text-4xl font-bold text-foreground">${plan.price}</span>
                <span className="text-muted-foreground">/month</span>
              </div>
              {plan.trialDays > 0 && (
                <p className="text-xs text-muted-foreground mb-4">{plan.trialDays}-day free trial included</p>
              )}
              <Button asChild className={`w-full mb-6`} variant={plan.isPopular ? "default" : "outline"}>
                <Link href={plan.price === 0 ? "/register" : `/subscribe/${plan.id}`}>
                  {plan.price === 0 ? "Get Started Free" : "Subscribe Now"} <ArrowRight className="ml-2 w-4 h-4" />
                </Link>
              </Button>
              <ul className="space-y-3">
                {(plan.planFeatures || []).slice(0, expandedPlan === idx ? undefined : 8).map((f: any) => (
                  <li key={f.featureKey} className="flex items-start gap-2 text-sm">
                    {f.isEnabled ? (
                      <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-green-500" />
                    ) : (
                      <XIcon className="w-4 h-4 mt-0.5 flex-shrink-0 text-muted-foreground/30" />
                    )}
                    <span className={f.isEnabled ? "text-foreground" : "text-muted-foreground/50"}>{f.featureName}</span>
                  </li>
                ))}
              </ul>
              {(plan.planFeatures || []).length > 8 && (
                <button
                  onClick={() => setExpandedPlan(expandedPlan === idx ? null : idx)}
                  className="mt-3 text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  {expandedPlan === idx ? "Show less" : `Show all ${plan.planFeatures.length} features`}
                  <ChevronDown className={`w-3 h-3 transition-transform ${expandedPlan === idx ? "rotate-180" : ""}`} />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Feature Comparison Table */}
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-foreground text-center mb-8">Full Feature Comparison</h2>
          <div className="overflow-x-auto rounded-2xl border bg-white/60 backdrop-blur-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-white/80">
                  <th className="text-left p-4 font-semibold text-foreground">Feature</th>
                  {displayPlans.map((p: any) => (
                    <th key={p.name} className="p-4 font-semibold text-foreground text-center min-w-[120px]">
                      {p.name}
                      <div className="text-xs font-normal text-muted-foreground mt-0.5">${p.price}/mo</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ALL_FEATURES.map((feat, i) => (
                  <tr key={feat.key} className={i % 2 === 0 ? "bg-white/40" : ""}>
                    <td className="p-4 text-foreground">{feat.name}</td>
                    {displayPlans.map((p: any) => {
                      const pf = (p.planFeatures || []).find((f: any) => f.featureKey === feat.key);
                      const enabled = pf?.isEnabled;
                      return (
                        <td key={p.name} className="p-4 text-center">
                          {enabled ? (
                            <Check className="w-5 h-5 text-green-500 mx-auto" />
                          ) : (
                            <XIcon className="w-5 h-5 text-muted-foreground/30 mx-auto" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* CTA */}
        <div className="max-w-4xl mx-auto text-center mt-20 p-12 rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white relative overflow-hidden">
          <div className="absolute top-[-30%] right-[-20%] w-[60%] h-[60%] bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <h2 className="text-3xl font-bold mb-4 relative z-10">Start Your Free Trial Today</h2>
          <p className="text-blue-100 mb-8 max-w-lg mx-auto relative z-10">
            No credit card required. Full access to all features for 14 days.
          </p>
          <Button asChild size="lg" variant="secondary" className="text-base px-8 h-12 shadow-lg relative z-10">
            <Link href="/register">Get Started Free <ArrowRight className="ml-2 w-4 h-4" /></Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
