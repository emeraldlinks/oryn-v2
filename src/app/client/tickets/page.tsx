"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { BentoGrid } from "@/components/shared/bento-grid";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Ticket, Plus, MessageSquare, Loader2, ChevronRight } from "lucide-react";
import { getClientToken } from "../layout";

export default function ClientTicketsPage() {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ subject: "", body: "" });

  useEffect(() => {
    const token = getClientToken();
    fetch("/api/client/tickets", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then(setTickets)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    const token = getClientToken();
    const res = await fetch("/api/client/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      const ticket = await res.json();
      setTickets((prev) => [ticket, ...prev]);
      setShowNew(false);
      setForm({ subject: "", body: "" });
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Support Tickets</h1>
          <p className="text-muted-foreground">Get help from our team</p>
        </div>
        <Button onClick={() => setShowNew(!showNew)}>
          <Plus className="mr-2 h-4 w-4" /> New Ticket
        </Button>
      </div>

      <BentoGrid>
        <StatCard title="Open Tickets" value={tickets.filter((t) => t.status === "open").length} icon={Ticket} />
        <StatCard title="Resolved" value={tickets.filter((t) => t.status === "closed" || t.status === "resolved").length} icon={MessageSquare} />
      </BentoGrid>

      {showNew && (
        <form onSubmit={submitTicket} className="p-4 rounded-lg border bg-muted/30 space-y-3">
          <Input placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
          <textarea
            className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm min-h-[100px]"
            placeholder="Describe your issue..."
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            required
          />
          <Button type="submit">Submit Ticket</Button>
        </form>
      )}

      <div className="rounded-lg border overflow-hidden">
        {tickets.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-12">No tickets yet.</p>
        ) : tickets.map((t) => (
          <Link
            key={t.id}
            href={`/client/tickets/${t.id}`}
            className="flex items-center justify-between p-4 border-b last:border-0 hover:bg-muted/30 transition-colors group"
          >
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{t.subject}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                #{t.id} · {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={t.status === "open" ? "warning" : "success"}>{t.status}</Badge>
              <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
