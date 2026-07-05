"use client";

import { useState, useEffect, useRef } from "react";
import { Bot, Send, Loader2, Shield, ShieldCheck, ShieldOff, Paperclip, Image, X } from "lucide-react";
import { TypewriterText } from "@/components/shared/typewriter-text";
import { getClientToken } from "../layout";

type ConsentMode = "auto" | "certain" | "confirm_all";

interface PendingConsent {
  action: string;
  params: Record<string, unknown>;
  reply: string;
  conversationId: number;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  done?: boolean;
  consent?: PendingConsent | null;
}

export default function ClientAiPage() {
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hi! I'm your AI assistant. How can I help you today?", done: true },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [consentMode, setConsentMode] = useState<ConsentMode>("certain");
  const [pendingConsent, setPendingConsent] = useState<PendingConsent | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedImageName, setSelectedImageName] = useState<string>("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("ai_consent_mode") as ConsentMode | null;
    if (saved) setConsentMode(saved);
  }, []);

  useEffect(() => {
    localStorage.setItem("ai_consent_mode", consentMode);
  }, [consentMode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    if ((!input.trim() && !selectedImage) || loading) return;
    const text = (input.trim() || (selectedImage ? "Extract data from this image" : "")).trim();
    const imageUrl = selectedImage;
    setInput("");
    setSelectedImage(null);
    setSelectedImageName("");

    // Add user message with image preview
    const userContent = imageUrl
      ? `[Image: ${selectedImageName || "attached image"}]\n${text || "Extract data from this image"}`
      : text;

    const userMsg: Message = { role: "user", content: userContent };
    if (imageUrl) {
      (userMsg as any)._imageUrl = imageUrl;
    }
    setMessages((prev) => [...prev, userMsg]);

    // If consent pending, send as modification
    if (pendingConsent) {
      const pc = pendingConsent;
      setMessages((prev) => [...prev, { role: "user", content: text }]);
      setLoading(true);
      setStatusText("Modifying action...");
      try {
        const token = getClientToken();
        const res = await fetch("/api/ai/chat?stream=true", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({
            conversationId: String(pc.conversationId),
            provider: "openai",
            consentMode,
            modifyConsent: {
              conversationId: pc.conversationId,
              originalAction: pc.action,
              originalParams: pc.params,
              message: text,
            },
          }),
        });
        if (!res.ok) throw new Error("Request failed");

        const reader = res.body?.getReader();
        if (!reader) throw new Error("No response body");
        const decoder = new TextDecoder();
        let buffer = "";
        let gotNewConsent = false;
        let content = "";
        let currentEvent = "";

        setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            if (trimmed.startsWith("event: ")) { currentEvent = trimmed.slice(7).trim(); continue; }
            if (!trimmed.startsWith("data: ")) { currentEvent = ""; continue; }
            const data = JSON.parse(trimmed.slice(6));

            if (currentEvent === "consent") {
              gotNewConsent = true;
              const newPc = { action: data.action, params: data.params || {}, reply: data.reply || "", conversationId: data.conversationId };
              setPendingConsent(newPc);
              setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], consent: newPc }; return next; });
            } else if (currentEvent === "status") {
              setStatusText(data.text || "");
            } else if (currentEvent === "error") {
              throw new Error(data.error || "Request failed");
            } else if (currentEvent === "done" && !gotNewConsent) {
              setPendingConsent(null);
              setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], content: data.content || "", done: true }; return next; });
            }
            currentEvent = "";
          }
        }
      } catch {
        setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], content: "Sorry, something went wrong.", done: true }; return next; });
      } finally {
        setLoading(false);
        setStatusText("");
      }
      return;
    }

    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);
    setLoading(true);
    setStatusText("Thinking...");

    try {
      const token = getClientToken();
      const body: any = { message: text, provider: "openai", consentMode };
      if (imageUrl) body.imageUrl = imageUrl;
      const res = await fetch("/api/ai/chat?stream=true", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Request failed");

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response body");
      const decoder = new TextDecoder();
      let buffer = "";
      let content = "";
      let currentEvent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          if (trimmed.startsWith("event: ")) { currentEvent = trimmed.slice(7).trim(); continue; }
          if (!trimmed.startsWith("data: ")) { currentEvent = ""; continue; }
          const data = JSON.parse(trimmed.slice(6));

          if (currentEvent === "token") {
            content += data.text || "";
            setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], content }; return next; });
          } else if (currentEvent === "status") {
            setStatusText(data.text || "");
          } else if (currentEvent === "consent") {
            const pc = { action: data.action, params: data.params || {}, reply: data.reply || "", conversationId: data.conversationId };
            setPendingConsent(pc);
            setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], consent: pc }; return next; });
          } else if (currentEvent === "error") {
            throw new Error(data.error || "Request failed");
          } else if (currentEvent === "done") {
            setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], content: data.content || content, done: true }; return next; });
          }
          currentEvent = "";
        }
      }
    } catch {
      setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], content: "Sorry, something went wrong. Please try again.", done: true }; return next; });
    } finally {
      setLoading(false);
      setStatusText("");
    }
  }

  function cycleConsentMode() {
    const modes: ConsentMode[] = ["auto", "certain", "confirm_all"];
    const idx = modes.indexOf(consentMode);
    setConsentMode(modes[(idx + 1) % modes.length]);
  }

  return (
    <div className="space-y-6 h-[calc(100vh-12rem)] flex flex-col">
      <div>
        <h1 className="text-3xl font-bold">AI Assistant</h1>
        <p className="text-muted-foreground">Ask questions, manage your data, get help</p>
      </div>

      <div className="flex-1 border rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            <span className="font-medium text-sm">AI Assistant</span>
          </div>
          <button
            onClick={cycleConsentMode}
            className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors"
            title={`Consent mode: ${consentMode}`}
          >
            {consentMode === "auto" && <ShieldOff className="h-3.5 w-3.5 text-muted-foreground" />}
            {consentMode === "certain" && <Shield className="h-3.5 w-3.5 text-amber-500" />}
            {consentMode === "confirm_all" && <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-xl px-4 py-3 ${msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                {msg.role === "assistant" && msg.done ? (
                  <TypewriterText content={msg.content} />
                ) : (
                  <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                )}
                {msg.role === "assistant" && !msg.content && !msg.consent && (
                  <span className="inline-block w-[2px] h-[1em] bg-primary/70 animate-pulse align-middle" />
                )}
                {msg.consent && (
                  <div className="mt-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-2">
                    <p className="text-xs text-muted-foreground">Allow assistant to <strong>{msg.consent.action.replace(/_/g, " ")}</strong>?</p>
                    <div className="flex gap-2 mt-2">
                      <button
                        onClick={async () => {
                          const pc = pendingConsent;
                          if (!pc) return;
                          setPendingConsent(null);
                          setLoading(true);
                          setStatusText("Proceeding...");
                          try {
                            const token = getClientToken();
                            const res = await fetch("/api/ai/chat?stream=true", {
                              method: "POST",
                              headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                              body: JSON.stringify({
                                conversationId: String(pc.conversationId),
                                provider: "openai",
                                consentMode,
                                consent: { action: pc.action, params: pc.params, approved: true, reply: pc.reply },
                              }),
                            });
                            if (res.ok) {
                              const reader = res.body?.getReader();
                              if (reader) {
                                const decoder = new TextDecoder();
                                let buffer = "";
                                let content = "";
                                let currentEvent = "";
                                setMessages((prev) => [...prev, { role: "assistant", content: "" }]);
                                while (true) {
                                  const { done, value } = await reader.read();
                                  if (done) break;
                                  buffer += decoder.decode(value, { stream: true });
                                  const lines = buffer.split("\n");
                                  buffer = lines.pop() || "";
                                  for (const line of lines) {
                                    const trimmed = line.trim();
                                    if (!trimmed) continue;
                                    if (trimmed.startsWith("event: ")) { currentEvent = trimmed.slice(7).trim(); continue; }
                                    if (!trimmed.startsWith("data: ")) { currentEvent = ""; continue; }
                                    const data = JSON.parse(trimmed.slice(6));
                                    if (currentEvent === "token") {
                                      content += data.text || "";
                                      setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], content }; return next; });
                                    } else if (currentEvent === "done") {
                                      setMessages((prev) => { const next = [...prev]; next[next.length - 1] = { ...next[next.length - 1], content: data.content || content, done: true }; return next; });
                                    }
                                    currentEvent = "";
                                  }
                                }
                              }
                            }
                          } catch {} finally {
                            setLoading(false);
                            setStatusText("");
                          }
                        }}
                        className="flex-1 h-7 text-xs rounded bg-emerald-600 text-white"
                      >
                        Allow
                      </button>
                      <button
                        onClick={async () => {
                          const pc = pendingConsent;
                          if (!pc) return;
                          setPendingConsent(null);
                          setLoading(true);
                          setStatusText("Cancelling...");
                          try {
                            const token = getClientToken();
                            await fetch("/api/ai/chat?stream=true", {
                              method: "POST",
                              headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                              body: JSON.stringify({
                                conversationId: String(pc.conversationId),
                                provider: "openai",
                                consentMode,
                                consent: { action: pc.action, params: pc.params, approved: false, reply: pc.reply },
                              }),
                            });
                          } catch {} finally {
                            setLoading(false);
                            setStatusText("");
                          }
                        }}
                        className="flex-1 h-7 text-xs rounded bg-muted text-muted-foreground"
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
          {(loading || statusText) && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-xl px-4 py-3 flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">{statusText || "Working..."}</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="p-3 border-t">
          {selectedImage && (
            <div className="flex items-center gap-2 mb-2 px-1">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-muted flex-shrink-0">
                <img src={selectedImage} alt="Preview" className="w-full h-full object-cover" />
              </div>
              <span className="text-xs text-muted-foreground truncate flex-1">{selectedImageName}</span>
              <button type="button" onClick={() => { setSelectedImage(null); setSelectedImageName(""); }} className="text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <input
              type="file"
              ref={imageInputRef}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  if (file.size > 10 * 1024 * 1024) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    setSelectedImage(reader.result as string);
                    setSelectedImageName(file.name);
                  };
                  reader.readAsDataURL(file);
                }
              }}
              accept="image/png,image/jpeg,image/gif,image/webp"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="h-10 w-10 rounded-xl border border-input bg-background flex items-center justify-center hover:bg-muted transition-colors flex-shrink-0"
              title="Attach image"
              disabled={loading}
            >
              <Image className="h-4 w-4 text-muted-foreground" />
            </button>
            <input
              placeholder={pendingConsent ? "Ask to modify..." : "Ask anything..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              disabled={loading}
              className="flex-1 h-10 rounded-xl border border-input bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
            <button
              onClick={send}
              disabled={!input.trim() || loading}
              className="h-10 w-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
