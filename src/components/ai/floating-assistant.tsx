"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { signOut } from "next-auth/react";
import { Bot, Send, X, Loader2, Sparkles, Minimize2, Check, AlertCircle, ExternalLink, LogOut, Shield, ShieldCheck, ShieldOff, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { TypewriterText } from "@/components/shared/typewriter-text";

interface ActionData {
  type: string;
  result: unknown;
  params: Record<string, unknown>;
}

interface PendingConsent {
  action: string;
  params: Record<string, unknown>;
  reply: string;
  conversationId: number;
}

interface WorkflowStep {
  action: string;
  reply: string;
  status: "pending" | "completed" | "failed" | "cancelled";
  result?: unknown;
  error?: string;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  provider?: string;
  action?: ActionData | null;
  actionError?: string | null;
  done?: boolean;
  consent?: PendingConsent | null;
}

type ConsentMode = "auto" | "certain" | "confirm_all";

const NAV_ACTION = "navigate_to_page";
const LOGOUT_ACTION = "logout_user";

const CONSENT_LABELS: Record<ConsentMode, { label: string; icon: typeof Shield }> = {
  auto: { label: "Auto", icon: ShieldOff },
  certain: { label: "Review", icon: Shield },
  confirm_all: { label: "Confirm All", icon: ShieldCheck },
};

export function FloatingAssistant() {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: "assistant", content: "Hi! I'm your AI assistant. Ask me anything about your workspace." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [pendingNav, setPendingNav] = useState<string | null>(null);
  const [provider, setProvider] = useState("openai");
  const [consentMode, setConsentMode] = useState<ConsentMode>("certain");
  const [pendingConsent, setPendingConsent] = useState<PendingConsent | null>(null);
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStep[] | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(-1);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("ai_provider");
    if (saved) setProvider(saved);
    const savedConsent = localStorage.getItem("ai_consent_mode") as ConsentMode | null;
    if (savedConsent) setConsentMode(savedConsent);
    function handler(e: CustomEvent) { setProvider(e.detail); }
    addEventListener("ai-provider-change", handler as EventListener);
    return () => removeEventListener("ai-provider-change", handler as EventListener);
  }, []);

  useEffect(() => {
    localStorage.setItem("ai_consent_mode", consentMode);
  }, [consentMode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleNav = useCallback((path: string) => {
    setPendingNav(path);
    setTimeout(() => window.location.href = path, 300);
  }, []);

  useEffect(() => {
    const lastMsg = messages[messages.length - 1];
    if (!lastMsg?.action) return;
    if (lastMsg.action.type === LOGOUT_ACTION) {
      signOut({ callbackUrl: "/login" });
    } else if (lastMsg.action.type === NAV_ACTION) {
      const path = (lastMsg.action.result as any)?.path;
      if (path && typeof path === "string") handleNav(path);
    }
  }, [messages, handleNav]);

  async function streamConsent(approved: boolean) {
    if (!pendingConsent) return;
    const pc = pendingConsent;
    setPendingConsent(null);
    setLoading(true);
    setStatusText(approved ? "Proceeding..." : "Cancelling...");

    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: approved ? `✅ You approved: ${pc.action}` : `⏭️ You declined: ${pc.action}`,
        action: null,
        actionError: null,
        done: false,
      },
    ]);

    try {
      const res = await fetch("/api/ai/chat?stream=true", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: String(pc.conversationId),
          provider,
          model: localStorage.getItem("ai_model") || undefined,
          consentMode,
          consent: { action: pc.action, params: pc.params, approved, reply: pc.reply },
        }),
      });
      if (!res.ok) throw new Error("Failed to get response");

      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = { ...next[next.length - 1], content: "" };
        return next;
      });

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

          const dataStr = trimmed.slice(6);
          let data: any;
          try { data = JSON.parse(dataStr); } catch { currentEvent = ""; continue; }

          if (currentEvent === "token") {
            content += data.text || "";
            setMessages((prev) => {
              const next = [...prev];
              const idx = next.length - 1;
              if (idx >= 0) next[idx] = { ...next[idx], content };
              return next;
            });
          } else if (currentEvent === "status") {
            setStatusText(data.text || "");
          } else if (currentEvent === "error") {
            throw new Error(data.error || "AI request failed");
          } else if (currentEvent === "plan") {
            const steps: WorkflowStep[] = (data.steps || []).map((s: any) => ({
              action: s.action, reply: s.reply || "", status: "pending" as const,
            }));
            setWorkflowSteps(steps);
            setCurrentStepIndex(-1);
          } else if (currentEvent === "step_start") {
            setCurrentStepIndex(data.index);
          } else if (currentEvent === "step_complete") {
            setWorkflowSteps((prev) => {
              if (!prev) return prev;
              const next = [...prev];
              if (next[data.index]) next[data.index] = { ...next[data.index], status: "completed", result: data.result };
              return next;
            });
          } else if (currentEvent === "step_error") {
            setWorkflowSteps((prev) => {
              if (!prev) return prev;
              const next = [...prev];
              if (next[data.index]) next[data.index] = { ...next[data.index], status: "failed", error: data.error };
              return next;
            });
          } else if (currentEvent === "plan_update") {
            const newSteps: WorkflowStep[] = (data.steps || []).map((s: any) => ({
              action: s.action, reply: s.reply || "", status: "pending" as const,
            }));
            setWorkflowSteps((prev) => prev ? [...prev, ...newSteps] : newSteps);
          } else if (currentEvent === "done") {
            if (data.workflow?.steps) {
              setWorkflowSteps(data.workflow.steps);
              setCurrentStepIndex(-1);
            } else {
              setWorkflowSteps(null);
              setCurrentStepIndex(-1);
            }
            setMessages((prev) => {
              const next = [...prev];
              const idx = next.length - 1;
              if (idx >= 0) next[idx] = {
                ...next[idx],
                content: data.content || content,
                provider: data.provider || provider,
                action: data.action || null,
                actionError: data.actionError || null,
                done: true,
              };
              return next;
            });
          }
          currentEvent = "";
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
      setStatusText("");
    }
  }

  async function send() {
    if (!input.trim() || loading) return;
    const text = input.trim();

    // If consent is pending, send as modification request
    if (pendingConsent) {
      const pc = pendingConsent;
      setInput("");
      setMessages((prev) => [...prev, { role: "user", content: text }]);
      setLoading(true);
      setStatusText("Modifying action...");

      try {
        const res = await fetch("/api/ai/chat?stream=true", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: String(pc.conversationId),
            provider,
            model: localStorage.getItem("ai_model") || undefined,
            consentMode,
            modifyConsent: {
              conversationId: pc.conversationId,
              originalAction: pc.action,
              originalParams: pc.params,
              message: text,
            },
          }),
        });
        if (!res.ok) throw new Error("Modification request failed");

        const reader = res.body?.getReader();
        if (!reader) throw new Error("No response body");
        const decoder = new TextDecoder();
        let buffer = "";
        let currentEvent = "";
        let gotNewConsent = false;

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
            const dataStr = trimmed.slice(6);
            let data: any;
            try { data = JSON.parse(dataStr); } catch { currentEvent = ""; continue; }

            if (currentEvent === "consent") {
              gotNewConsent = true;
              const newPc: PendingConsent = {
                action: data.action,
                params: data.params || {},
                reply: data.reply || "",
                conversationId: data.conversationId,
              };
              setPendingConsent(newPc);
              setMessages((prev) => {
                const next = [...prev];
                const idx = next.length - 1;
                if (idx >= 0) next[idx] = { ...next[idx], consent: newPc };
                return next;
              });
            } else if (currentEvent === "status") {
              setStatusText(data.text || "");
            } else if (currentEvent === "token") {
              // Only handle tokens if no new consent was emitted
            } else if (currentEvent === "plan") {
              const steps: WorkflowStep[] = (data.steps || []).map((s: any) => ({
                action: s.action, reply: s.reply || "", status: "pending" as const,
              }));
              setWorkflowSteps(steps);
              setCurrentStepIndex(-1);
            } else if (currentEvent === "step_start") {
              setCurrentStepIndex(data.index);
            } else if (currentEvent === "step_complete") {
              setWorkflowSteps((prev) => {
                if (!prev) return prev;
                const next = [...prev];
                if (next[data.index]) next[data.index] = { ...next[data.index], status: "completed", result: data.result };
                return next;
              });
            } else if (currentEvent === "step_error") {
              setWorkflowSteps((prev) => {
                if (!prev) return prev;
                const next = [...prev];
                if (next[data.index]) next[data.index] = { ...next[data.index], status: "failed", error: data.error };
                return next;
              });
            } else if (currentEvent === "plan_update") {
              const newSteps: WorkflowStep[] = (data.steps || []).map((s: any) => ({
                action: s.action, reply: s.reply || "", status: "pending" as const,
              }));
              setWorkflowSteps((prev) => prev ? [...prev, ...newSteps] : newSteps);
            } else if (currentEvent === "error") {
              throw new Error(data.error || "Modification failed");
            } else if (currentEvent === "done") {
              if (!gotNewConsent) {
                if (data.workflow?.steps) {
                  setWorkflowSteps(data.workflow.steps);
                  setCurrentStepIndex(-1);
                } else {
                  setWorkflowSteps(null);
                  setCurrentStepIndex(-1);
                }
                setPendingConsent(null);
                setMessages((prev) => {
                  const next = [...prev];
                  const idx = next.length - 1;
                  if (idx >= 0) next[idx] = {
                    ...next[idx],
                    content: data.content || "",
                    provider: data.provider || provider,
                    action: data.action || null,
                    actionError: data.actionError || null,
                    done: true,
                  };
                  return next;
                });
              }
            }
            currentEvent = "";
          }
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Modification failed");
      } finally {
        setLoading(false);
        setStatusText("");
      }
      return;
    }

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setLoading(true);
    setStatusText("Sending...");

    try {
      const res = await fetch("/api/ai/chat?stream=true", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, provider, model: localStorage.getItem("ai_model") || undefined, consentMode }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "AI request failed");
      }

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "", provider, action: null, actionError: null, done: false },
      ]);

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

          const dataStr = trimmed.slice(6);
          let data: any;
          try { data = JSON.parse(dataStr); } catch { currentEvent = ""; continue; }

          if (currentEvent === "token") {
            content += data.text || "";
            setMessages((prev) => {
              const next = [...prev];
              const idx = next.length - 1;
              if (idx >= 0) next[idx] = { ...next[idx], content };
              return next;
            });
          } else if (currentEvent === "status") {
            setStatusText(data.text || "");
          } else if (currentEvent === "consent") {
            const pc: PendingConsent = {
              action: data.action,
              params: data.params || {},
              reply: data.reply || "",
              conversationId: data.conversationId,
            };
            setPendingConsent(pc);
            setMessages((prev) => {
              const next = [...prev];
              const idx = next.length - 1;
              if (idx >= 0) next[idx] = { ...next[idx], consent: pc };
              return next;
            });
          } else if (currentEvent === "plan") {
            const steps: WorkflowStep[] = (data.steps || []).map((s: any) => ({
              action: s.action, reply: s.reply || "", status: "pending" as const,
            }));
            setWorkflowSteps(steps);
            setCurrentStepIndex(-1);
          } else if (currentEvent === "step_start") {
            setCurrentStepIndex(data.index);
          } else if (currentEvent === "step_complete") {
            setWorkflowSteps((prev) => {
              if (!prev) return prev;
              const next = [...prev];
              if (next[data.index]) next[data.index] = { ...next[data.index], status: "completed", result: data.result };
              return next;
            });
          } else if (currentEvent === "step_error") {
            setWorkflowSteps((prev) => {
              if (!prev) return prev;
              const next = [...prev];
              if (next[data.index]) next[data.index] = { ...next[data.index], status: "failed", error: data.error };
              return next;
            });
          } else if (currentEvent === "plan_update") {
            const newSteps: WorkflowStep[] = (data.steps || []).map((s: any) => ({
              action: s.action, reply: s.reply || "", status: "pending" as const,
            }));
            setWorkflowSteps((prev) => prev ? [...prev, ...newSteps] : newSteps);
          } else if (currentEvent === "error") {
            throw new Error(data.error || "AI request failed");
          } else if (currentEvent === "done") {
            if (data.workflow?.steps) {
              setWorkflowSteps(data.workflow.steps);
              setCurrentStepIndex(-1);
            } else {
              setWorkflowSteps(null);
              setCurrentStepIndex(-1);
            }
            setMessages((prev) => {
              const next = [...prev];
              const idx = next.length - 1;
              if (idx >= 0) next[idx] = {
                ...next[idx],
                content: data.content || content,
                provider: data.provider || provider,
                action: data.action || null,
                actionError: data.actionError || null,
                done: true,
              };
              return next;
            });
          }
          currentEvent = "";
        }
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Request failed";
      toast.error(errMsg);
      setMessages((prev) => {
        const next = [...prev];
        const idx = next.length - 1;
        if (idx >= 0 && next[idx].role === "assistant" && !next[idx].content) {
          next[idx] = { ...next[idx], content: `Error: ${errMsg}` };
        } else {
          next.push({ role: "assistant", content: `Error: ${errMsg}` });
        }
        return next;
      });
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

  const ConsentIcon = CONSENT_LABELS[consentMode].icon;

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-6 right-6 h-14 w-14 rounded-full bg-gradient-to-br from-primary/90 to-primary shadow-xl hover:shadow-2xl hover:scale-105 transition-all duration-300 flex items-center justify-center z-50 group"
        >
          <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping opacity-20 group-hover:opacity-30" />
          <Sparkles className="h-6 w-6 text-primary-foreground relative z-10" />
        </button>
      )}

      {open && (
        <div
          className={`fixed bottom-6 right-6 z-50 rounded-2xl border bg-card shadow-2xl transition-all duration-300 flex flex-col ${
            minimized ? "h-auto w-auto" : "w-[420px] h-[560px]"
          }`}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b bg-gradient-to-r from-primary/5 via-primary/10 to-primary/5 rounded-t-2xl">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-primary" />
              <span className="font-semibold text-sm">AI Assistant</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={cycleConsentMode}
                className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors group relative"
                title={`Consent mode: ${CONSENT_LABELS[consentMode].label}`}
              >
                <ConsentIcon className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
              <button
                onClick={() => setMinimized(!minimized)}
                className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors"
              >
                <Minimize2 className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
              <button
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors"
              >
                <X className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </div>
          </div>

          {!minimized && (
            <>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[90%] space-y-1.5`}>
                      <div
                        className={`rounded-2xl px-4 py-2.5 ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground rounded-br-md"
                            : "bg-muted/70 rounded-bl-md"
                        }`}
                      >
                        {msg.role === "assistant" && msg.provider && (
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="inline-flex items-center text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-primary/10 text-primary">
                              {msg.provider}
                            </span>
                          </div>
                        )}
                        {msg.role === "assistant" && msg.done ? (
                          <TypewriterText content={msg.content} />
                        ) : (
                          <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        )}
                        {msg.role === "assistant" && !msg.content && !msg.consent && (
                          <span className="inline-block w-[2px] h-[1em] bg-primary/70 animate-pulse align-middle" />
                        )}
                      </div>

                      {msg.consent && !msg.done && (
                        <div className="bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40 rounded-xl px-3 py-3 ml-1 space-y-2">
                          <div className="flex items-center gap-1.5">
                            <Shield className="h-3.5 w-3.5 text-amber-600" />
                            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                              Confirm Action
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            The assistant wants to <strong className="text-foreground">{msg.consent.action.replace(/_/g, " ")}</strong>
                          </p>
                          {Object.keys(msg.consent.params).length > 0 && (
                            <pre className="text-[10px] whitespace-pre-wrap text-muted-foreground bg-muted/50 rounded-lg p-2 max-h-20 overflow-y-auto">
                              {JSON.stringify(msg.consent.params, null, 2)}
                            </pre>
                          )}
                          <p className="text-[11px] text-muted-foreground italic border-t border-amber-200/40 pt-2">
                            {msg.consent.reply}
                          </p>
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => streamConsent(true)}
                              disabled={loading}
                              className="flex-1 h-8 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-50"
                            >
                              Allow
                            </button>
                            <button
                              onClick={() => streamConsent(false)}
                              disabled={loading}
                              className="flex-1 h-8 text-xs font-medium rounded-lg bg-muted text-muted-foreground hover:bg-muted/80 transition-colors disabled:opacity-50"
                            >
                              Deny
                            </button>
                          </div>
                        </div>
                      )}

                      {msg.action && msg.action.type === NAV_ACTION && (
                        <div className="bg-blue-50/80 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40 rounded-xl px-3 py-2.5 ml-1">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <ExternalLink className="h-3.5 w-3.5 text-blue-600" />
                              <span className="text-xs font-medium text-blue-600">Navigate to page</span>
                            </div>
                            <button
                              onClick={() => {
                                const path = (msg.action!.result as any)?.path;
                                if (path) handleNav(path);
                              }}
                              disabled={pendingNav !== null}
                              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
                            >
                              {pendingNav ? <Loader2 className="h-3 w-3 animate-spin" /> : <ExternalLink className="h-3 w-3" />}
                              Go
                            </button>
                          </div>
                          <p className="text-[10px] text-blue-600/70 mt-0.5">{(msg.action.result as any)?.path || "Navigating..."}</p>
                        </div>
                      )}

                      {msg.action && msg.action.type === LOGOUT_ACTION && (
                        <div className="bg-orange-50/80 dark:bg-orange-950/20 border border-orange-200/60 dark:border-orange-800/40 rounded-xl px-3 py-2.5 ml-1">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <LogOut className="h-3.5 w-3.5 text-orange-600" />
                              <span className="text-xs font-medium text-orange-600">Logging out...</span>
                            </div>
                            <LogOut className="h-3.5 w-3.5 text-orange-600 animate-pulse" />
                          </div>
                        </div>
                      )}

                      {msg.action && msg.action.type !== NAV_ACTION && msg.action.type !== LOGOUT_ACTION && (
                        <div className="bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40 rounded-xl px-3 py-2 ml-1">
                          <div className="flex items-center gap-1.5 mb-1">
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="text-[11px] font-medium text-emerald-600">{msg.action.type.replace(/_/g, " ")}</span>
                          </div>
                          {msg.action.result && (
                            <pre className="text-[10px] whitespace-pre-wrap text-muted-foreground max-h-24 overflow-y-auto">
                              {JSON.stringify(msg.action.result, null, 2).slice(0, 500)}
                            </pre>
                          )}
                        </div>
                      )}

                      {msg.actionError && (
                        <div className="bg-red-50/80 dark:bg-red-950/20 border border-red-200/60 dark:border-red-800/40 rounded-xl px-3 py-2 ml-1">
                          <div className="flex items-center gap-1.5">
                            <AlertCircle className="h-3 w-3 text-red-500" />
                            <span className="text-[11px] text-red-600">{msg.actionError}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {(loading || statusText) && (
                  <div className="flex justify-start">
                    <div className="bg-muted/70 rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2.5">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                      <span className="text-xs text-muted-foreground min-w-0">{statusText || "Working..."}</span>
                    </div>
                  </div>
                )}
                {workflowSteps && workflowSteps.length > 0 && (
                  <div className="flex justify-start">
                    <div className="bg-indigo-50/80 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-800/40 rounded-xl px-4 py-3 ml-1 w-full max-w-[95%] space-y-2">
                      <div className="flex items-center gap-1.5 mb-1">
                        <ListChecks className="h-3.5 w-3.5 text-indigo-600" />
                        <span className="text-xs font-medium text-indigo-600">Workflow Plan</span>
                      </div>
                      {workflowSteps.map((step, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs">
                          <span className={`mt-0.5 flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                            step.status === "completed" ? "bg-emerald-100 text-emerald-700" :
                            step.status === "failed" ? "bg-red-100 text-red-700" :
                            step.status === "cancelled" ? "bg-gray-100 text-gray-400" :
                            currentStepIndex === i ? "bg-indigo-100 text-indigo-700" :
                            "bg-muted text-muted-foreground"
                          }`}>
                            {step.status === "completed" ? "✓" :
                             step.status === "failed" ? "✗" :
                             step.status === "cancelled" ? "–" :
                             currentStepIndex === i ? "→" : String(i + 1)}
                          </span>
                          <div className="flex-1 min-w-0">
                            <span className={`font-medium ${currentStepIndex === i ? "text-indigo-700 dark:text-indigo-300" : "text-foreground"}`}>
                              {step.action.replace(/_/g, " ")}
                            </span>
                            <span className="text-muted-foreground ml-1">— {step.reply}</span>
                            {step.status === "completed" && step.result && (
                              <pre className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                                {JSON.stringify(step.result).slice(0, 100)}
                              </pre>
                            )}
                            {step.status === "failed" && step.error && (
                              <p className="text-[10px] text-red-500 mt-0.5">{step.error}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <div className="p-3 border-t bg-background/50">
                <div className="flex gap-2">
                  <input
                    placeholder={pendingConsent ? "Ask to modify..." : "Ask, search, or navigate..."}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    disabled={loading}
                    className="flex-1 h-10 rounded-xl border border-input bg-background px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
                  />
                  <button
                    onClick={send}
                    disabled={!input.trim() || loading}
                    className="h-10 w-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </button>
                </div>
                <div className="flex items-center justify-between mt-1.5 px-0.5">
                  <p className="text-[10px] text-muted-foreground">
                    Try: "show contacts", "take me to staff", "search the web for..."
                  </p>
                  <span className="text-[9px] text-muted-foreground/60 font-mono">
                    {CONSENT_LABELS[consentMode].label}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
