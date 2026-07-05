"use client";

import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { BentoCard } from "@/components/shared/bento-grid";
import { getClientToken } from "@/app/client/layout";
import { Loader2, Send, ArrowLeft, User, Bot, Paperclip } from "lucide-react";
import Link from "next/link";

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const token = getClientToken();
    fetch(`/api/client/tickets/${id}/messages`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [data?.messages]);

  async function sendReply() {
    if (!reply.trim() || sending) return;
    setSending(true);
    try {
      const token = getClientToken();
      const res = await fetch(`/api/client/tickets/${id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ body: reply.trim() }),
      });
      if (!res.ok) throw new Error("Failed to send");
      const msg = await res.json();
      setData((prev: any) => ({
        ...prev,
        messages: [...(prev?.messages || []), msg],
      }));
      setReply("");
    } catch {} finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
    );
  }

  const ticket = data?.ticket;
  const messages = data?.messages || [];

  return (
    <div className="space-y-4">
      <Link href="/client/tickets" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" />
        Back to Tickets
      </Link>

      <div>
        <h1 className="text-2xl font-bold">{ticket?.subject || "Ticket"}</h1>
        <div className="flex items-center gap-2 mt-1">
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
            ticket?.status === "open" ? "bg-amber-100 text-amber-700" :
            ticket?.status === "resolved" ? "bg-emerald-100 text-emerald-700" :
            "bg-blue-100 text-blue-700"
          }`}>
            {ticket?.status}
          </span>
          <span className="text-xs text-muted-foreground">#{ticket?.id}</span>
        </div>
      </div>

      <BentoCard>
        <div className="space-y-4 max-h-[50vh] overflow-y-auto p-1">
          {messages.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No messages yet. Start the conversation.</p>
          ) : (
            messages.map((msg: any, i: number) => (
              <div key={msg.id || i} className={`flex ${msg.isFromClient ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] space-y-1`}>
                  <div className={`rounded-xl px-4 py-2.5 ${msg.isFromClient ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                    <div className="flex items-center gap-1.5 mb-1">
                      {msg.isFromClient ? (
                        <User className="h-3 w-3" />
                      ) : (
                        <Bot className="h-3 w-3" />
                      )}
                      <span className="text-[10px] opacity-70">{msg.isFromClient ? "You" : "Support"}</span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap">{msg.body}</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground px-1">
                    {msg.createdAt ? new Date(msg.createdAt).toLocaleString() : ""}
                  </p>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        <div className="flex gap-2 mt-4 pt-3 border-t">
          <input
            placeholder="Type your reply..."
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
            disabled={sending}
            className="flex-1 h-10 rounded-xl border border-input bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
          />
          <button
            onClick={sendReply}
            disabled={!reply.trim() || sending}
            className="h-10 px-4 rounded-xl bg-primary text-primary-foreground flex items-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50 text-sm"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send
          </button>
        </div>
      </BentoCard>
    </div>
  );
}
