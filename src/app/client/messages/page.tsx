"use client";

import { useState, useEffect, useRef } from "react";
import { BentoCard } from "@/components/shared/bento-grid";
import { Input } from "@/components/ui/input";
import { Loader2, Send, MessageSquare, Paperclip, X } from "lucide-react";
import { getClientToken } from "../layout";
import { toast } from "sonner";

type ChatMsg = {
  id: number;
  body: string;
  sender: string;
  fileUrl?: string;
  fileName?: string;
  createdAt: string;
};

export default function ClientMessagesPage() {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [conversationId, setConversationId] = useState<string>("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const token = getClientToken();

  useEffect(() => {
    fetchHistory();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // SSE subscription
  useEffect(() => {
    if (eventSourceRef.current) eventSourceRef.current.close();
    if (!conversationId) return;

    const es = new EventSource(`/api/chat/subscribe?conversationId=${conversationId}`);
    eventSourceRef.current = es;

    es.addEventListener("message", (e) => {
      try {
        const msg = JSON.parse(e.data);
        setMessages((prev) => [...prev, msg]);
      } catch {}
    });

    return () => { es.close(); eventSourceRef.current = null; };
  }, [conversationId]);

  async function fetchHistory() {
    try {
      const res = await fetch("/api/chat/conversations?client=true", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const convos = await res.json();
      if (Array.isArray(convos) && convos.length > 0) {
        const convoId = convos[0].conversationId;
        setConversationId(convoId);
        const msgRes = await fetch(`/api/chat?conversationId=${convoId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const msgs = await msgRes.json();
        setMessages(Array.isArray(msgs) ? msgs : []);
      }
    } catch {} finally {
      setLoading(false);
    }
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if ((!input.trim() && !selectedFile) || sending) return;
    setSending(true);

    try {
      let fileUrl = "";
      let fileName = "";
      if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        const uploadRes = await fetch("/api/chat/upload", {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        if (uploadRes.ok) {
          const data = await uploadRes.json();
          fileUrl = data.fileUrl;
          fileName = data.fileName;
        }
        setSelectedFile(null);
      }

      const body = input.trim() || (fileUrl ? fileName : "");
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          conversationId: conversationId || undefined,
          body,
          fileUrl: fileUrl || undefined,
          fileName: fileName || undefined,
        }),
      });

      if (res.ok) {
        const msg = await res.json();
        setMessages((prev) => [...prev, msg]);
        setInput("");
        if (!conversationId && msg.conversationId) {
          setConversationId(msg.conversationId);
        }
      }
    } catch {
      toast.error("Failed to send");
    } finally {
      setSending(false);
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error("File too large (max 10MB)");
        return;
      }
      setSelectedFile(file);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
    );
  }

  return (
    <div className="space-y-6 h-[calc(100vh-12rem)] flex flex-col">
      <div>
        <h1 className="text-3xl font-bold">Messages</h1>
        <p className="text-muted-foreground">Chat with our support team</p>
      </div>

      <BentoCard className="flex-1 flex flex-col p-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-sm text-muted-foreground">
              <MessageSquare className="h-10 w-10 mb-2 text-muted-foreground/50" />
              <p>No messages yet. Send us a message!</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.sender === "client" || msg.sender === "visitor";
              return (
                <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[75%] space-y-1`}>
                    <div className={`rounded-xl px-3 py-2 ${isMe ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      {msg.fileUrl ? (
                        <div className="space-y-1">
                          <a
                            href={msg.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-sm underline underline-offset-2"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                            {msg.fileName || "File"}
                          </a>
                          {msg.body && msg.body !== msg.fileName && (
                            <p className="text-sm mt-1">{msg.body}</p>
                          )}
                        </div>
                      ) : (
                        <p className="text-sm whitespace-pre-wrap">{msg.body}</p>
                      )}
                    </div>
                    <p className={`text-[10px] text-muted-foreground px-1 ${isMe ? "text-right" : "text-left"}`}>
                      {msg.createdAt ? new Date(msg.createdAt).toLocaleString() : ""}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={send} className="p-3 border-t">
          {selectedFile && (
            <div className="flex items-center gap-2 mb-2 px-1">
              <Paperclip className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs text-muted-foreground truncate flex-1">{selectedFile.name}</span>
              <button type="button" onClick={() => setSelectedFile(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              className="hidden"
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 w-10 rounded-xl border border-input bg-background flex items-center justify-center hover:bg-muted transition-colors flex-shrink-0"
            >
              <Paperclip className="h-4 w-4 text-muted-foreground" />
            </button>
            <Input
              placeholder="Type a message..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 h-10"
              disabled={sending}
            />
            <button
              type="submit"
              disabled={(!input.trim() && !selectedFile) || sending}
              className="h-10 px-4 rounded-xl bg-primary text-primary-foreground flex items-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50 text-sm"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
        </form>
      </BentoCard>
    </div>
  );
}
