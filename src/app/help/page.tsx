"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BookOpen, Bot, FileCode, Globe, Mail, MessageSquare, Plug, Shield, BookMarked } from "lucide-react";

const sections = [
  {
    title: "Getting Started",
    icon: BookOpen,
    links: [
      { label: "Admin Dashboard", href: "/admin" },
      { label: "Client Portal", href: "/client" },
      { label: "AI Assistant", href: "/admin/ai" },
    ],
  },
  {
    title: "Integrations",
    icon: Plug,
    links: [
      { label: "WhatsApp Setup", href: "/admin/integrations/whatsapp" },
      { label: "Email Configuration", href: "/admin/settings/email" },
      { label: "AI Providers", href: "/admin/ai" },
    ],
  },
  {
    title: "Developer Docs",
    icon: FileCode,
    links: [
      { label: "Plugin Development", href: "/docs/plugin-development.md" },
      { label: "Marketplace", href: "/admin/marketplace" },
      { label: "Plugin Management", href: "/admin/plugins" },
    ],
  },
  {
    title: "Support",
    icon: MessageSquare,
    links: [
      { label: "Help Desk", href: "/admin/help-desk" },
      { label: "Knowledge Base", href: "/admin/help-desk" },
    ],
  },
];

export default function HelpPage() {
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Help & Support</h1>
          <p className="mt-2 text-muted-foreground">
            Documentation, guides, and resources for getting the most out of Oryn.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {sections.map((section) => (
            <Card key={section.title}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <section.icon className="h-5 w-5 text-primary" />
                  {section.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {section.links.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    className="flex items-center gap-2 rounded-lg border p-3 text-sm transition-colors hover:bg-accent"
                  >
                    <Globe className="h-4 w-4 text-muted-foreground" />
                    {link.label}
                  </a>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Quick Links
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button variant="outline" asChild>
              <a href="/admin"><Bot className="mr-2 h-4 w-4" />Dashboard</a>
            </Button>
            <Button variant="outline" asChild>
              <a href="/admin/ai"><Bot className="mr-2 h-4 w-4" />AI Assistant</a>
            </Button>
            <Button variant="outline" asChild>
              <a href="/admin/messages"><MessageSquare className="mr-2 h-4 w-4" />Messages</a>
            </Button>
            <Button variant="outline" asChild>
              <a href="/admin/settings/email"><Mail className="mr-2 h-4 w-4" />Email Settings</a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
