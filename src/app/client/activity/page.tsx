"use client";

import { useState, useEffect } from "react";
import { BentoCard } from "@/components/shared/bento-grid";
import { getClientToken } from "../layout";
import { Loader2, Phone, Mail, Calendar, Activity as ActivityIcon, MessageSquare, Clock, User } from "lucide-react";

export default function ClientActivityPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getClientToken();
    fetch("/api/client/activity", {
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

  const activities = data?.activities || [];
  const calls = data?.calls || [];
  const messages = data?.messages || [];
  const meetings = data?.meetings || [];

  const timeline: { date: string; items: any[] }[] = [];
  const allEvents = [
    ...activities.map((a: any) => ({ ...a, _type: "activity" })),
    ...calls.map((c: any) => ({ ...c, _type: "call" })),
    ...messages.map((m: any) => ({ ...m, _type: "message" })),
    ...meetings.map((m: any) => ({ ...m, _type: "meeting" })),
  ].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  for (const event of allEvents) {
    const date = new Date(event.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    let day = timeline.find((d) => d.date === date);
    if (!day) {
      day = { date, items: [] };
      timeline.push(day);
    }
    day.items.push(event);
  }

  function renderEvent(event: any) {
    const iconMap: Record<string, any> = {
      activity: ActivityIcon,
      call: Phone,
      message: Mail,
      meeting: Calendar,
    };
    const Icon = iconMap[event._type] || ActivityIcon;

    const colorMap: Record<string, string> = {
      activity: "text-blue-600 bg-blue-100 dark:bg-blue-900/30",
      call: "text-green-600 bg-green-100 dark:bg-green-900/30",
      message: "text-purple-600 bg-purple-100 dark:bg-purple-900/30",
      meeting: "text-orange-600 bg-orange-100 dark:bg-orange-900/30",
    };

    const labelMap: Record<string, string> = {
      activity: "Activity",
      call: "Call",
      message: "Message",
      meeting: "Meeting",
    };

    return (
      <div key={`${event._type}-${event.id}`} className="flex items-start gap-3 py-2">
        <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${colorMap[event._type] || "bg-muted text-muted-foreground"}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${colorMap[event._type] || "bg-muted text-muted-foreground"}`}>
              {labelMap[event._type]}
            </span>
            {event.user && (
              <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                <User className="h-3 w-3" />
                {event.user.firstName} {event.user.lastName}
              </span>
            )}
          </div>
          <p className="text-sm font-medium mt-0.5">{event.subject || event.title || event.body?.slice(0, 80) || ""}</p>
          {event.body && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{event.body}</p>}
          {event._type === "call" && (
            <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>{(event.duration || 0) > 0 ? `${event.duration}s` : "No duration"}</span>
              <span>{event.direction === "inbound" ? "Incoming" : "Outgoing"}</span>
            </div>
          )}
          {event._type === "meeting" && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {event.scheduledAt ? new Date(event.scheduledAt).toLocaleString() : ""}
            </p>
          )}
          {event._type === "message" && (
            <p className="text-xs text-muted-foreground mt-0.5">{event.direction === "inbound" ? "From" : "To"}: {event.fromAddress || event.toAddress || ""}</p>
          )}
        </div>
        <span className="text-xs text-muted-foreground flex-shrink-0">{new Date(event.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Activity Timeline</h1>
        <p className="text-muted-foreground">Your full interaction history with the business</p>
      </div>

      <BentoCard>
        {timeline.length === 0 ? (
          <div className="text-center py-12 text-sm text-muted-foreground">
            <ActivityIcon className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
            <p>No activity yet</p>
          </div>
        ) : (
          <div className="space-y-6">
            {timeline.map((day) => (
              <div key={day.date}>
                <h3 className="text-sm font-semibold text-muted-foreground mb-2 sticky top-0 bg-background/80 backdrop-blur-sm py-1">
                  {day.date}
                </h3>
                <div className="space-y-1">
                  {day.items.map(renderEvent)}
                </div>
              </div>
            ))}
          </div>
        )}
      </BentoCard>
    </div>
  );
}
