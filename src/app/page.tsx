"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Bot, MessageSquare, Users, BarChart3, Shield, Zap, Workflow, Globe, ChevronRight,
  Star, Check, ArrowRight, Menu, X, Layers, Database, Headphones, Lock, Cloud,
} from "lucide-react";

const features = [
  { icon: Users, title: "Contact Management", desc: "360° contact profiles with activity history, deal tracking, and client portal" },
  { icon: Bot, title: "AI Virtual Assistant", desc: "Multi-provider AI with 80+ actions, consent system, and multi-step workflows" },
  { icon: MessageSquare, title: "WhatsApp Integration", desc: "Direct Meta Cloud API — no Twilio. Send messages, templates, buttons" },
  { icon: BarChart3, title: "Sales Pipeline", desc: "Deal stages, forecasting, health scores, and commission management" },
  { icon: Workflow, title: "Automation Flows", desc: "Drag-free workflow engine with conditions, triggers, and 5 action types" },
  { icon: Globe, title: "Plugin Marketplace", desc: "8+ curated plugins + MCP Server for Claude Desktop & Cursor" },
  { icon: Database, title: "Inventory & Staff", desc: "Full inventory management and staff scheduling with compliance tracking" },
  { icon: Shield, title: "Enterprise Security", desc: "2FA, SSO, RBAC, audit logs, GDPR export, rate limiting, CSRF protection" },
  { icon: Cloud, title: "File Library", desc: "Cloudinary-powered file storage with type validation and quota management" },
  { icon: Layers, title: "Project Management", desc: "Projects, milestones, tasks, and team collaboration" },
  { icon: Lock, title: "Client Portal", desc: "Self-service portal with tickets, orders, invoices, documents, and AI chat" },
  { icon: Headphones, title: "Multi-Channel comms", desc: "Email campaigns, calls, meetings, live chat, and social media" },
];

const testimonials = [
  { name: "Sarah Chen", role: "CEO, TechFlow Inc", content: "Oryn replaced 7 different tools. Our team productivity doubled in the first month.", rating: 5 },
  { name: "James Okafor", role: "Operations Lead, Kora Services", content: "The AI assistant handles 60% of our customer inquiries. Absolutely game-changing.", rating: 5 },
  { name: "Priya Sharma", role: "Sales Director, Nexus Global", content: "From lead to close, everything is in one place. The WhatsApp integration sealed the deal.", rating: 5 },
];

export default function LandingPage() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [plans, setPlans] = useState<any[]>([]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    fetch("/api/subscription/plans").then(r => r.json()).then(d => setPlans(d || [])).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-blue-50/30 to-indigo-50/30">
      {/* Nav */}
      <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${scrolled ? "bg-white/80 backdrop-blur-xl border-b shadow-sm" : "bg-transparent"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold text-foreground">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white text-sm font-bold">O</div>
            Oryn
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
            <Link href="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
            <Link href="#features" className="hover:text-foreground transition-colors">Features</Link>
            <a href="#testimonials" className="hover:text-foreground transition-colors">Testimonials</a>
            <Link href="/login" className="hover:text-foreground transition-colors">Sign In</Link>
            <Button asChild size="sm">
              <Link href="/register">Get Started Free</Link>
            </Button>
          </nav>
          <button className="md:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
        {mobileOpen && (
          <div className="md:hidden bg-white/95 backdrop-blur-xl border-b px-4 py-4 space-y-3">
            <Link href="/pricing" className="block text-sm font-medium" onClick={() => setMobileOpen(false)}>Pricing</Link>
            <Link href="#features" className="block text-sm font-medium" onClick={() => setMobileOpen(false)}>Features</Link>
            <a href="#testimonials" className="block text-sm font-medium" onClick={() => setMobileOpen(false)}>Testimonials</a>
            <Link href="/login" className="block text-sm font-medium" onClick={() => setMobileOpen(false)}>Sign In</Link>
            <Button asChild className="w-full" size="sm"><Link href="/register">Get Started Free</Link></Button>
          </div>
        )}
      </header>

      {/* Hero */}
      <section className="relative pt-32 pb-20 px-4 overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-gradient-to-br from-blue-400/20 via-indigo-400/10 to-transparent rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] bg-gradient-to-bl from-violet-400/15 via-purple-400/10 to-transparent rounded-full blur-3xl pointer-events-none" />
        <div className="max-w-7xl mx-auto text-center relative">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border bg-white/50 backdrop-blur-sm text-sm text-muted-foreground mb-8">
            <Zap className="w-4 h-4 text-blue-600" /> The all-in-one CRM replacing 15+ SaaS tools
          </div>
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-foreground leading-[1.1] mb-6">
            Your Entire Business
            <br />
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">in One Platform</span>
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
            AI-powered CRM with WhatsApp integration, automation flows, project management,
            inventory, staff management, and a plugin marketplace — no HubSpot or Salesforce needed.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button asChild size="lg" className="text-base px-8 h-12 shadow-lg shadow-blue-600/20">
              <Link href="/register">Start Free Trial <ArrowRight className="ml-2 w-4 h-4" /></Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="text-base px-8 h-12">
              <Link href="/pricing">View Pricing <ChevronRight className="ml-1 w-4 h-4" /></Link>
            </Button>
          </div>
          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 max-w-3xl mx-auto mt-20">
            {[
              { label: "Active Users", value: "5,000+" },
              { label: "Businesses", value: "1,200+" },
              { label: "AI Actions/mo", value: "2M+" },
              { label: "Avg Productivity", value: "+340%" },
            ].map(s => (
              <div key={s.label} className="text-center">
                <div className="text-2xl sm:text-3xl font-bold text-foreground">{s.value}</div>
                <div className="text-sm text-muted-foreground mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 px-4 relative">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">Everything You Need to Scale</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              20+ integrated modules — from CRM to inventory, AI to automation, all in one platform.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f) => (
              <div key={f.title} className="group relative p-6 rounded-2xl border bg-white/60 backdrop-blur-sm hover:bg-white/80 hover:shadow-lg hover:shadow-blue-600/5 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600/10 to-indigo-600/10 flex items-center justify-center mb-4 group-hover:from-blue-600/20 group-hover:to-indigo-600/20 transition-colors">
                  <f.icon className="w-5 h-5 text-blue-600" />
                </div>
                <h3 className="font-semibold text-foreground mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Preview */}
      <section className="py-24 px-4 bg-gradient-to-b from-transparent via-blue-50/20 to-indigo-50/20">
        <div className="max-w-7xl mx-auto text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">Simple, Transparent Pricing</h2>
          <p className="text-muted-foreground max-w-xl mx-auto mb-12">
            Start free. Upgrade when you need more power. All plans include a 14-day free trial.
          </p>
          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {(plans.length > 0 ? plans : [
              { id: 0, name: "Starter", price: 0, description: "For small teams getting started", isPopular: false, planFeatures: [
                { featureKey: "unlimited_contacts", isEnabled: true, featureName: "Up to 500 contacts" },
                { featureKey: "email_campaigns", isEnabled: true, featureName: "Email campaigns" },
                { featureKey: "multiple_users", isEnabled: false, featureName: "Up to 2 users" },
                { featureKey: "ai_assistant", isEnabled: true, featureName: "AI assistant" },
              ]},
              { id: 0, name: "Professional", price: 29, description: "For growing teams", isPopular: true, planFeatures: [
                { featureKey: "unlimited_contacts", isEnabled: true, featureName: "Unlimited contacts" },
                { featureKey: "ai_assistant", isEnabled: true, featureName: "AI assistant" },
                { featureKey: "whatsapp_integration", isEnabled: true, featureName: "WhatsApp integration" },
                { featureKey: "multiple_users", isEnabled: true, featureName: "Up to 10 users" },
                { featureKey: "automation_workflows", isEnabled: true, featureName: "Automation workflows" },
              ]},
              { id: 0, name: "Enterprise", price: 99, description: "For large organizations", isPopular: false, planFeatures: [
                { featureKey: "unlimited_contacts", isEnabled: true, featureName: "Everything in Pro" },
                { featureKey: "staff_management", isEnabled: true, featureName: "Staff management" },
                { featureKey: "inventory_management", isEnabled: true, featureName: "Inventory management" },
                { featureKey: "custom_branding", isEnabled: true, featureName: "Custom branding" },
                { featureKey: "priority_support", isEnabled: true, featureName: "Priority support" },
              ]},
            ]).slice(0, 3).map((plan: any) => (
              <div key={plan.id || plan.name} className={`relative p-8 rounded-2xl border text-left transition-all duration-300 ${
                plan.isPopular
                  ? "bg-white border-blue-200 shadow-xl shadow-blue-600/10 scale-[1.02]"
                  : "bg-white/60 backdrop-blur-sm border hover:shadow-lg"
              }`}>
                {plan.isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-semibold">
                    Most Popular
                  </div>
                )}
                <h3 className="text-xl font-bold text-foreground mb-2">{plan.name}</h3>
                <p className="text-sm text-muted-foreground mb-4">{plan.description}</p>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-foreground">${plan.price}</span>
                  <span className="text-muted-foreground">/month</span>
                </div>
                <Button asChild className={`w-full mb-6 ${plan.isPopular ? "" : "variant-outline"}`} variant={plan.isPopular ? "default" : "outline"}>
                  <Link href={plan.price === 0 ? "/register" : `/subscribe/${plan.id || plan.name}`}>
                    {plan.price === 0 ? "Get Started Free" : "Subscribe"}
                  </Link>
                </Button>
                <ul className="space-y-3">
                  {(plan.planFeatures || []).slice(0, 5).map((f: any) => (
                    <li key={f.featureKey} className="flex items-start gap-2 text-sm">
                      <Check className={`w-4 h-4 mt-0.5 flex-shrink-0 ${f.isEnabled ? "text-green-500" : "text-muted-foreground/30"}`} />
                      <span className={f.isEnabled ? "text-foreground" : "text-muted-foreground/50 line-through"}>{f.featureName}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-10">
            <Button asChild variant="outline" size="lg">
              <Link href="/pricing">Compare All Plans <ChevronRight className="ml-1 w-4 h-4" /></Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-24 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">Loved by Teams Worldwide</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">See what our customers have to say about Oryn.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {testimonials.map((t) => (
              <div key={t.name} className="p-6 rounded-2xl border bg-white/60 backdrop-blur-sm">
                <div className="flex gap-1 mb-4">
                  {Array.from({ length: t.rating }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                  ))}
                </div>
                <p className="text-sm text-muted-foreground mb-4 leading-relaxed">&ldquo;{t.content}&rdquo;</p>
                <div>
                  <div className="font-semibold text-sm text-foreground">{t.name}</div>
                  <div className="text-xs text-muted-foreground">{t.role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-4">
        <div className="max-w-4xl mx-auto text-center p-12 rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white relative overflow-hidden">
          <div className="absolute top-[-30%] right-[-20%] w-[60%] h-[60%] bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <h2 className="text-3xl sm:text-4xl font-bold mb-4 relative z-10">Ready to Transform Your Business?</h2>
          <p className="text-blue-100 text-lg mb-8 max-w-lg mx-auto relative z-10">
            Join 1,200+ businesses already using Oryn. Start your free trial today — no credit card required.
          </p>
          <Button asChild size="lg" variant="secondary" className="text-base px-8 h-12 shadow-lg relative z-10">
            <Link href="/register">Start Free Trial <ArrowRight className="ml-2 w-4 h-4" /></Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-4 border-t bg-white/50">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <div className="w-6 h-6 rounded bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white text-xs font-bold">O</div>
            Oryn
          </div>
          <div className="flex items-center gap-6 text-sm text-muted-foreground">
            <Link href="/pricing" className="hover:text-foreground">Pricing</Link>
            <Link href="/help" className="hover:text-foreground">Help</Link>
            <a href="#features" className="hover:text-foreground">Features</a>
            <Link href="/login" className="hover:text-foreground">Sign In</Link>
          </div>
          <div className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} Oryn. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
