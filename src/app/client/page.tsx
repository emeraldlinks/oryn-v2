"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { BentoGrid, BentoCard } from "@/components/shared/bento-grid";
import { StatCard } from "@/components/shared/stat-card";
import { getClientToken } from "./layout";
import { ShoppingCart, FileText, Ticket, Loader2, Activity as ActivityIcon, FileUp, Phone, Mail, Calendar, User } from "lucide-react";

export default function ClientPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getClientToken();
    fetch("/api/client/dashboard", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
    );
  }

  const stats = data?.stats || {};
  const orders = data?.recentOrders || [];
  const recentActivity = data?.recentActivity || [];
  const contact = data?.contact;

  function getActivityIcon(type: string) {
    if (type === "call" || type?.includes("call")) return Phone;
    if (type === "message" || type?.includes("email") || type?.includes("mail")) return Mail;
    if (type === "meeting" || type?.includes("meeting")) return Calendar;
    if (type === "ticket_created" || type === "ticket_reply") return Ticket;
    if (type === "file_shared") return FileUp;
    return ActivityIcon;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">
          {contact ? `${contact.firstName} ${contact.lastName}` : "My Portal"}
        </h1>
        <p className="text-muted-foreground">Your business relationship overview</p>
      </div>

      <BentoGrid>
        <StatCard title="Active Orders" value={stats.activeOrders ?? "—"} icon={ShoppingCart} />
        <StatCard title="Open Invoices" value={stats.openInvoices ?? "—"} icon={FileText} />
        <StatCard title="Support Tickets" value={stats.supportTickets ?? "—"} icon={Ticket} />
        <StatCard title="Shared Files" value={stats.sharedFiles ?? "—"} icon={FileUp} />
      </BentoGrid>

      <BentoGrid>
        <BentoCard colSpan={2}>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Recent Activity</h3>
              <Link href="/client/activity" className="text-xs text-primary hover:underline">View all →</Link>
            </div>
            {recentActivity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent activity.</p>
            ) : (
              <div className="space-y-2">
                {recentActivity.map((a: any) => {
                  const Icon = getActivityIcon(a.type);
                  return (
                    <div key={a.id} className="flex items-start gap-2 p-2 rounded-lg hover:bg-muted/30 transition-colors">
                      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                        <Icon className="h-3.5 w-3.5 text-blue-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm">{a.subject || a.type?.replace(/_/g, " ")}</p>
                        {a.body && <p className="text-xs text-muted-foreground line-clamp-1">{a.body}</p>}
                      </div>
                      <span className="text-[10px] text-muted-foreground flex-shrink-0">
                        {a.createdAt ? new Date(a.createdAt).toLocaleDateString() : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </BentoCard>

        <BentoCard>
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Recent Orders</h3>
            {orders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No orders yet.</p>
            ) : orders.map((item: any) => (
              <div key={item.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                <div>
                  <p className="text-sm font-medium">#{item.id}</p>
                  <p className="text-xs text-muted-foreground">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                    item.status === "completed" || item.status === "Completed" ? "bg-emerald-100 text-emerald-700" :
                    item.status === "in_progress" ? "bg-blue-100 text-blue-700" :
                    "bg-amber-100 text-amber-700"
                  }`}>
                    {item.status}
                  </span>
                  <span className="text-sm font-medium">{item.totalAmount ? `$${item.totalAmount}` : ""}</span>
                </div>
              </div>
            ))}
          </div>
        </BentoCard>
      </BentoGrid>
    </div>
  );
}
