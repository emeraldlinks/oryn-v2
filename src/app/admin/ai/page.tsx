"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { signOut } from "next-auth/react";
import { DashboardShell } from "@/components/dashboards/dashboard-shell";
import { BentoCard } from "@/components/shared/bento-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { TypewriterText } from "@/components/shared/typewriter-text";
import {
  Send, Bot, Key, Plus, Trash2, Loader2, Check, X, Eye, EyeOff, History, AlertCircle,
  ExternalLink, LogOut, Shield, ShieldCheck, ShieldOff, ListChecks, Image,
} from "lucide-react";

const NAV_ACTION = "navigate_to_page";
const LOGOUT_ACTION = "logout_user";

const PROVIDERS = [
  { value: "openai", label: "OpenAI" },
  { value: "grok", label: "Grok" },
  { value: "deepseek", label: "DeepSeek" },
  { value: "claude", label: "Claude" },
  { value: "qwen", label: "Qwen" },
  { value: "kimi", label: "Kimi" },
  { value: "nvidia", label: "NVIDIA" },
  { value: "huggingface", label: "HuggingFace" },
  { value: "opencode", label: "OpenCode" },
  { value: "custom", label: "Custom" },
];

const PROVIDER_MODELS: Record<string, { value: string; label: string }[]> = {
  openai: [
    { value: "gpt-4o", label: "GPT-4o" },
    { value: "gpt-4o-mini", label: "GPT-4o Mini" },
    { value: "gpt-4-turbo", label: "GPT-4 Turbo" },
    { value: "gpt-4", label: "GPT-4" },
    { value: "gpt-3.5-turbo", label: "GPT-3.5 Turbo" },
    { value: "o1", label: "o1" },
    { value: "o1-mini", label: "o1 Mini" },
    { value: "o3-mini", label: "o3 Mini" },
  ],
  grok: [
    { value: "grok-2", label: "Grok 2" },
    { value: "grok-beta", label: "Grok Beta" },
  ],
  deepseek: [
    { value: "deepseek-chat", label: "DeepSeek Chat" },
    { value: "deepseek-reasoner", label: "DeepSeek Reasoner" },
  ],
  claude: [
    { value: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet" },
    { value: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
    { value: "claude-3-opus-20240229", label: "Claude 3 Opus" },
    { value: "claude-3-sonnet-20240229", label: "Claude 3 Sonnet" },
    { value: "claude-3-haiku-20240307", label: "Claude 3 Haiku" },
  ],
  qwen: [
    { value: "qwen-max", label: "Qwen Max" },
    { value: "qwen-plus", label: "Qwen Plus" },
    { value: "qwen-turbo", label: "Qwen Turbo" },
  ],
  kimi: [
    { value: "moonshot-v1-8k", label: "Moonshot v1 8K" },
    { value: "moonshot-v1-32k", label: "Moonshot v1 32K" },
    { value: "moonshot-v1-128k", label: "Moonshot v1 128K" },
  ],
  nvidia: [
    { value: "meta/llama-3.1-405b-instruct", label: "Llama 3.1 405B" },
    { value: "meta/llama-3.1-70b-instruct", label: "Llama 3.1 70B" },
    { value: "meta/llama-3.1-8b-instruct", label: "Llama 3.1 8B" },
    { value: "mistralai/mistral-7b-instruct-v0.3", label: "Mistral 7B" },
    { value: "nvidia/nemotron-4-340b-instruct", label: "Nemotron 4 340B" },
  ],
  huggingface: [
    { value: "mistralai/Mistral-7B-Instruct-v0.3", label: "Mistral 7B Instruct" },
    { value: "HuggingFaceH4/zephyr-7b-beta", label: "Zephyr 7B" },
    { value: "microsoft/phi-2", label: "Phi 2" },
    { value: "google/gemma-7b-it", label: "Gemma 7B IT" },
    { value: "meta-llama/Llama-2-7b-chat-hf", label: "Llama 2 7B Chat" },
  ],
  opencode: [
    { value: "opencode-model", label: "OpenCode Model" },
  ],
  custom: [],
};

const PROVIDER_ICONS: Record<string, string> = {
  openai: "OpenAI",
  grok: "Grok",
  deepseek: "DeepSeek",
  claude: "Claude",
  qwen: "Qwen",
  kimi: "Kimi",
  nvidia: "NVIDIA",
  huggingface: "HuggingFace",
  opencode: "OpenCode",
  custom: "Custom",
};

const ICON_COLORS: Record<string, string> = {
  openai: "bg-green-100 text-green-700",
  grok: "bg-indigo-100 text-indigo-700",
  deepseek: "bg-purple-100 text-purple-700",
  claude: "bg-orange-100 text-orange-700",
  qwen: "bg-red-100 text-red-700",
  kimi: "bg-pink-100 text-pink-700",
  nvidia: "bg-emerald-100 text-emerald-700",
  huggingface: "bg-yellow-100 text-yellow-700",
  opencode: "bg-slate-100 text-slate-700",
  custom: "bg-gray-100 text-gray-700",
};

interface ActionInfo {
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

type ConsentMode = "auto" | "certain" | "confirm_all";

interface WorkflowStep {
  action: string;
  reply: string;
  status: "pending" | "completed" | "failed" | "cancelled";
  result?: unknown;
  error?: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  provider?: string;
  action?: ActionInfo | null;
  actionError?: string | null;
  done?: boolean;
  consent?: PendingConsent | null;
}

interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  provider: string;
  createdAt: string;
}

interface ApiKey {
  id: number;
  provider: string;
  apiKey: string;
  baseUrl: string | null;
  modelName: string | null;
  systemPrompt: string | null;
  scope: "user" | "workspace";
  active: boolean;
  lastUsed: string | null;
  createdAt: string;
}

export default function AiPage() {
  const [activeTab, setActiveTab] = useState("assistant");
  const [provider, setProvider] = useState("openai");
  const [conversations, setConversations] = useState<Conversation[]>([
    {
      id: "conv-1",
      title: "New Conversation",
      messages: [
        { role: "assistant", content: "Hi! I'm your AI assistant. How can I help you today?", provider: "openai" },
      ],
      provider: "openai",
      createdAt: new Date().toISOString(),
    },
  ]);
  const [activeConvId, setActiveConvId] = useState("conv-1");
  const [input, setInput] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedImageName, setSelectedImageName] = useState<string>("");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [consentMode, setConsentMode] = useState<ConsentMode>("certain");
  const [pendingConsent, setPendingConsent] = useState<PendingConsent | null>(null);
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStep[] | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(-1);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("ai_provider");
    const savedConsent = localStorage.getItem("ai_consent_mode") as ConsentMode | null;
    if (savedConsent) setConsentMode(savedConsent);
    if (saved) setProvider(saved);
    function handler(e: CustomEvent) { setProvider(e.detail); }
    addEventListener("ai-provider-change", handler as EventListener);
    return () => removeEventListener("ai-provider-change", handler as EventListener);
  }, []);

  useEffect(() => {
    localStorage.setItem("ai_consent_mode", consentMode);
  }, [consentMode]);

  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newKeyProvider, setNewKeyProvider] = useState("openai");
  const [newKeyValue, setNewKeyValue] = useState("");
  const [newKeyScope, setNewKeyScope] = useState<"user" | "workspace">("user");
  const [newKeyBaseUrl, setNewKeyBaseUrl] = useState("");
  const [newKeyModelName, setNewKeyModelName] = useState("");
  const [newKeySystemPrompt, setNewKeySystemPrompt] = useState("");
  const [showNewKey, setShowNewKey] = useState(false);
  const [pendingNav, setPendingNav] = useState<string | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const activeConv = conversations.find((c) => c.id === activeConvId) || conversations[0];

  const handleNav = useCallback((path: string) => {
    setPendingNav(path);
    setTimeout(() => { window.location.href = path; }, 300);
  }, []);

  useEffect(() => {
    const allMsgs = activeConv?.messages || [];
    const lastMsg = allMsgs[allMsgs.length - 1];
    if (!lastMsg?.action) return;
    if (lastMsg.action.type === LOGOUT_ACTION) {
      signOut({ callbackUrl: "/login" });
    } else if (lastMsg.action.type === NAV_ACTION) {
      const path = (lastMsg.action.result as any)?.path;
      if (path && typeof path === "string" && !pendingNav) {
        handleNav(path);
      }
    }
  }, [activeConv?.messages, activeConvId, pendingNav, handleNav]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConv?.messages]);

  useEffect(() => {
    if (activeTab === "keys") loadApiKeys();
  }, [activeTab]);

  function createNewConversation() {
    const id = `conv-${Date.now()}`;
    const newConv: Conversation = {
      id,
      title: "New Conversation",
      messages: [
        { role: "assistant", content: "Hi! I'm your AI assistant. How can I help you today?", provider },
      ],
      provider,
      createdAt: new Date().toISOString(),
    };
    setConversations((prev) => [newConv, ...prev]);
    setActiveConvId(id);
  }

  function generateTitle(content: string): string {
    return content.length > 40 ? content.slice(0, 40) + "..." : content;
  }

  async function streamConsent(approved: boolean) {
    if (!pendingConsent) return;
    const pc = pendingConsent;
    setPendingConsent(null);
    setLoading(true);
    setStatusText(approved ? "Proceeding..." : "Cancelling...");

    updateLastAssistant(
      approved ? `✅ You approved: ${pc.action}` : `⏭️ You declined: ${pc.action}`,
      provider, null, null, false
    );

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

      updateLastAssistant("", provider, null, null, false);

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
            updateLastAssistant(content, provider, null, null);
          } else if (currentEvent === "status") {
            setStatusText(data.text || "");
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
            if (data.content) content = data.content;
            updateLastAssistant(content, data.provider || provider, data.action || null, data.actionError || null, true);
            if (data.conversationId) setActiveConvId(String(data.conversationId));
            if (data.workflow?.steps) {
              setWorkflowSteps(data.workflow.steps);
              setCurrentStepIndex(-1);
            } else {
              setWorkflowSteps(null);
              setCurrentStepIndex(-1);
            }
          }
          currentEvent = "";
        }
      }
    } catch {
      toast.error("Failed to get AI response");
      updateLastAssistant("Sorry, something went wrong.", provider, null, null);
    } finally {
      setLoading(false);
      setStatusText("");
    }
  }

  async function sendMessage() {
    if ((!input.trim() && !selectedImage) || loading) return;
    const text = (input.trim() || (selectedImage ? "Extract data from this image" : "")).trim();
    const imageUrl = selectedImage;
    setInput("");
    setSelectedImage(null);
    setSelectedImageName("");

    // If consent is pending, send as modification request
    if (pendingConsent) {
      const pc = pendingConsent;
      const userMsg: Message = { role: "user", content: text };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? { ...c, messages: [...c.messages, userMsg] }
            : c
        )
      );
      setInput("");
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
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === activeConvId
                    ? {
                        ...c,
                        messages: c.messages.map((m, i) =>
                          i === c.messages.length - 1 && m.role === "assistant"
                            ? { ...m, consent: newPc }
                            : m
                        ),
                      }
                    : c
                )
              );
            } else if (currentEvent === "status") {
              setStatusText(data.text || "");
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
                setPendingConsent(null);
                if (data.workflow?.steps) {
                  setWorkflowSteps(data.workflow.steps);
                  setCurrentStepIndex(-1);
                } else {
                  setWorkflowSteps(null);
                  setCurrentStepIndex(-1);
                }
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === activeConvId
                      ? {
                          ...c,
                          messages: c.messages.map((m, i) =>
                            i === c.messages.length - 1 && m.role === "assistant"
                              ? { ...m, content: data.content || "", provider: data.provider || provider, action: data.action || null, actionError: data.actionError || null, done: true }
                              : m
                          ),
                        }
                      : c
                  )
                );
              }
            }
            currentEvent = "";
          }
        }
      } catch {
        toast.error("Failed to modify action");
      } finally {
        setLoading(false);
        setStatusText("");
      }
      return;
    }

    const userMsg: Message = { role: "user", content: text };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConvId
          ? {
              ...c,
              messages: [...c.messages, userMsg],
              title: c.title === "New Conversation" ? generateTitle(text) : c.title,
            }
          : c
      )
    );
    setInput("");
    setLoading(true);

    const placeholderMsg: Message = { role: "assistant", content: "", provider, action: null, actionError: null, done: false };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConvId
          ? { ...c, messages: [...c.messages, placeholderMsg] }
          : c
      )
    );

    try {
      const res = await fetch("/api/ai/chat?stream=true", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          conversationId: activeConvId.startsWith("conv-") ? undefined : activeConvId,
          provider,
          model: localStorage.getItem("ai_model") || undefined,
          consentMode,
          ...(imageUrl ? { imageUrl } : {}),
        }),
      });
      if (!res.ok) throw new Error("Failed to get response");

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
            updateLastAssistant(content, provider, null, null);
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
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeConvId
                  ? {
                      ...c,
                      messages: c.messages.map((m, i) =>
                        i === c.messages.length - 1 && m.role === "assistant"
                          ? { ...m, consent: pc }
                          : m
                      ),
                    }
                  : c
              )
            );
          } else if (currentEvent === "error") {
            throw new Error(data.error || "AI request failed");
          } else if (currentEvent === "plan") {
            const steps: WorkflowStep[] = (data.steps || []).map((s: any) => ({
              action: s.action,
              reply: s.reply || "",
              status: "pending" as const,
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
              action: s.action,
              reply: s.reply || "",
              status: "pending" as const,
            }));
            setWorkflowSteps((prev) => prev ? [...prev, ...newSteps] : newSteps);
          } else if (currentEvent === "done") {
            if (data.content) content = data.content;
            updateLastAssistant(content, data.provider || provider, data.action || null, data.actionError || null, true);
            if (data.conversationId) setActiveConvId(String(data.conversationId));
            if (data.workflow?.steps) {
              setWorkflowSteps(data.workflow.steps);
              setCurrentStepIndex(-1);
            } else {
              setWorkflowSteps(null);
              setCurrentStepIndex(-1);
            }
          }
          currentEvent = "";
        }
      }
    } catch {
      toast.error("Failed to get AI response");
      updateLastAssistant("Sorry, I encountered an error. Please try again.", provider, null, null);
    } finally {
      setLoading(false);
      setStatusText("");
    }
  }

  function updateLastAssistant(
    content: string,
    prov: string,
    action: any,
    actionError: string | null,
    done = false
  ) {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConvId
          ? {
              ...c,
              messages: c.messages.map((m, i) =>
                i === c.messages.length - 1 && m.role === "assistant"
                  ? { ...m, content, provider: prov, action, actionError, done }
                  : m
              ),
            }
          : c
      )
    );
  }

  function cycleConsentMode() {
    const modes: ConsentMode[] = ["auto", "certain", "confirm_all"];
    const idx = modes.indexOf(consentMode);
    setConsentMode(modes[(idx + 1) % modes.length]);
  }

  function formatActionResult(val: unknown): string {
    if (val === null || val === undefined) return "";
    if (typeof val === "string") return val;
    try { return JSON.stringify(val, null, 2).slice(0, 2000); }
    catch { return String(val); }
  }

  function getResultSummary(result: unknown): string {
    if (!result) return "";
    if (Array.isArray(result)) return `${result.length} items`;
    if (typeof result === "object") {
      const o = result as Record<string, unknown>;
      if (o.total !== undefined) return `Total: ${o.total}`;
      if (o.count !== undefined) return `${o.count}`;
      if (o.checkedIn !== undefined) return `${o.checkedIn}/${o.total}`;
      if (o.results) return `${(o.results as any[]).length} results`;
      return "Done";
    }
    return String(result).slice(0, 50);
  }

  async function loadApiKeys() {
    setKeysLoading(true);
    try {
      const res = await fetch("/api/ai-keys");
      if (res.ok) setApiKeys(await res.json());
    } catch {} finally {
      setKeysLoading(false);
    }
  }

  async function addApiKey() {
    if (!newKeyValue.trim()) return;
    try {
      const res = await fetch("/api/ai-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: newKeyProvider,
          apiKey: newKeyValue,
          scope: newKeyScope,
          baseUrl: newKeyBaseUrl || undefined,
          modelName: newKeyModelName || undefined,
          systemPrompt: newKeySystemPrompt || undefined,
        }),
      });
      if (res.ok) {
        toast.success("API key added");
        setShowAddModal(false);
        setNewKeyValue("");
        setNewKeyBaseUrl("");
        setNewKeyModelName("");
        setNewKeySystemPrompt("");
        setNewKeyProvider("openai");
        setNewKeyScope("user");
        setShowNewKey(false);
        loadApiKeys();
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to add key");
      }
    } catch {
      toast.error("Failed to add API key");
    }
  }

  async function deleteApiKey(id: number) {
    try {
      const res = await fetch(`/api/ai-keys?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("API key deleted");
        loadApiKeys();
      }
    } catch {
      toast.error("Failed to delete API key");
    }
  }

  async function toggleApiKey(id: number, currentActive: boolean) {
    try {
      const res = await fetch("/api/ai-keys", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, active: !currentActive }),
      });
      if (res.ok) {
        toast.success(`API key ${currentActive ? "deactivated" : "activated"}`);
        loadApiKeys();
      }
    } catch {
      toast.error("Failed to update API key");
    }
  }

  async function testApiKey(provider: string, apiKey: string, baseUrl?: string, modelName?: string) {
    setTestingKey(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey, baseUrl, modelName }),
      });
      const data = await res.json();
      setTestResult(data);
      if (data.success) {
        toast.success(`Connected: ${data.provider}/${data.model}`);
      } else {
        toast.error(data.error || "Connection failed");
      }
    } catch {
      setTestResult({ success: false, message: "Request failed" });
      toast.error("Test request failed");
    } finally {
      setTestingKey(false);
    }
  }

  const tabs = [
    { id: "assistant", label: "AI Assistant", icon: Bot },
    { id: "keys", label: "API Keys", icon: Key },
  ];

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">AI Assistant</h1>
            <p className="text-muted-foreground">AI-powered assistant and API key management</p>
          </div>
        </div>

        <div className="flex gap-2 flex-wrap border-b pb-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
                  activeTab === t.id
                    ? "border-b-2 border-primary text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {activeTab === "assistant" && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[calc(100vh-16rem)]">
            <div className="lg:col-span-1 border rounded-lg overflow-hidden flex flex-col">
              <div className="p-3 border-b bg-muted/30 flex items-center justify-between">
                <h3 className="text-sm font-medium flex items-center gap-2">
                  <History className="h-4 w-4" />
                  Conversations
                </h3>
                <Button size="sm" variant="ghost" onClick={createNewConversation}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="overflow-y-auto flex-1">
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => setActiveConvId(conv.id)}
                    className={`w-full text-left p-3 border-b hover:bg-muted/30 transition-colors ${
                      activeConvId === conv.id ? "bg-muted/50" : ""
                    }`}
                  >
                    <p className="text-sm font-medium truncate">{conv.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(conv.createdAt).toLocaleDateString()}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3 border rounded-lg flex flex-col">
              <div className="p-3 border-b bg-muted/30 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Bot className="h-5 w-5 text-primary" />
                  <span className="text-sm font-medium">AI Assistant</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={cycleConsentMode}
                    className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors group relative"
                    title={`Consent mode: ${consentMode}`}
                  >
                    {consentMode === "auto" && <ShieldOff className="h-3.5 w-3.5 text-muted-foreground" />}
                    {consentMode === "certain" && <Shield className="h-3.5 w-3.5 text-amber-500" />}
                    {consentMode === "confirm_all" && <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />}
                  </button>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    className="flex h-8 rounded-lg border border-input bg-background px-2 py-1 text-xs"
                  >
                    {PROVIDERS.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                  <Button size="sm" variant="outline" onClick={createNewConversation}>
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    New
                  </Button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {activeConv?.messages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] space-y-2`}>
                      <div
                        className={`rounded-lg px-4 py-3 ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        }`}
                      >
                        {msg.role === "assistant" && msg.provider && (
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`inline-flex items-center text-[10px] font-medium px-1.5 py-0.5 rounded ${ICON_COLORS[msg.provider] || "bg-muted text-muted-foreground"}`}>
                              {PROVIDER_ICONS[msg.provider] || msg.provider}
                            </span>
                          </div>
                        )}
                        {msg.role === "assistant" && msg.done ? (
                          <TypewriterText content={msg.content} />
                        ) : (
                          <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                        )}
                        {msg.role === "assistant" && !msg.content && !msg.consent && (
                          <span className="inline-block w-[2px] h-[1em] bg-primary/70 animate-pulse align-middle" />
                        )}
                      </div>

                      {msg.consent && !msg.done && (
                        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-3 ml-1 space-y-2">
                          <div className="flex items-center gap-1.5">
                            <Shield className="h-3.5 w-3.5 text-amber-600" />
                            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Confirm Action</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            The assistant wants to <strong className="text-foreground">{msg.consent.action.replace(/_/g, " ")}</strong>
                          </p>
                          {Object.keys(msg.consent.params).length > 0 && (
                            <pre className="text-[10px] whitespace-pre-wrap text-muted-foreground bg-muted/50 rounded-lg p-2 max-h-20 overflow-y-auto">
                              {JSON.stringify(msg.consent.params, null, 2)}
                            </pre>
                          )}
                          <p className="text-[11px] text-muted-foreground italic border-t border-amber-200/40 pt-2">{msg.consent.reply}</p>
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
                        <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg px-3 py-2.5 ml-1">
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
                              {pendingNav ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <>
                                  <ExternalLink className="h-3 w-3" />
                                  Go
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-[10px] text-blue-600/70 mt-0.5">
                            {(msg.action.result as any)?.path || "Navigating..."}
                          </p>
                        </div>
                      )}

                      {msg.action && msg.action.type === LOGOUT_ACTION && (
                        <div className="bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 rounded-lg px-3 py-2.5 ml-1">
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
                        <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2 ml-1">
                          <div className="flex items-center gap-1.5 mb-1">
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="text-xs font-medium text-emerald-600">
                              {msg.action.type.replace(/_/g, " ")}
                            </span>
                            <span className="text-[10px] text-muted-foreground ml-auto">
                              {getResultSummary(msg.action.result)}
                            </span>
                          </div>
                          {msg.action.result !== undefined && msg.action.result !== null && (
  <pre className="text-xs whitespace-pre-wrap text-muted-foreground max-h-32 overflow-y-auto">
    {String(formatActionResult(msg.action.result))}
  </pre>
)}
                        </div>
                      )}

                      {msg.actionError && (
                        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2 ml-1">
                          <div className="flex items-center gap-1.5">
                            <AlertCircle className="h-3 w-3 text-red-500" />
                            <span className="text-xs text-red-600">{msg.actionError}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {(loading || statusText) && (
                  <div className="flex justify-start">
                    <div className="bg-muted rounded-lg px-4 py-3 flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm text-muted-foreground min-w-0">{statusText || "AI is thinking..."}</span>
                    </div>
                  </div>
                )}
                {workflowSteps && workflowSteps.length > 0 && (
                  <div className="flex justify-start">
                    <div className="bg-indigo-50/80 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-800/40 rounded-xl px-4 py-3 ml-1 w-full max-w-[90%] space-y-2">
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
                            {step.status === "completed" && step.result !== undefined && (
  <pre className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
    {JSON.stringify(step.result) ?? ""}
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
                    title="Attach image for AI to extract data from"
                    disabled={loading}
                  >
                    <Image className="h-4 w-4 text-muted-foreground" />
                  </button>
                  <Input
                    placeholder={pendingConsent ? "Ask to modify..." : "Ask, search, or navigate..."}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage();
                      }
                    }}
                    disabled={loading}
                  />
                  <Button onClick={sendMessage} disabled={(!input.trim() && !selectedImage) || loading}>
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
                <div className="flex justify-end mt-1">
                  <span className="text-[10px] text-muted-foreground/60 font-mono">{consentMode}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "keys" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-1">
              <h3 className="font-medium">API Keys</h3>
              <p className="text-sm text-muted-foreground">Manage AI provider API keys.</p>
            </div>
            <div className="lg:col-span-2">
              <BentoCard>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      {apiKeys.length} key{apiKeys.length !== 1 ? "s" : ""} configured
                    </p>
                    <Button size="sm" onClick={() => setShowAddModal(true)}>
                      <Plus className="h-4 w-4 mr-1" />
                      Add Key
                    </Button>
                  </div>
                  {keysLoading ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : apiKeys.length === 0 ? (
                    <div className="text-center py-8 text-sm text-muted-foreground">
                      No API keys configured. Add your first key to get started.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b">
                            <th className="text-left py-2 pr-4 font-medium">Provider</th>
                            <th className="text-left py-2 px-2 font-medium">Model</th>
                            <th className="text-center py-2 px-2 font-medium">Scope</th>
                            <th className="text-center py-2 px-2 font-medium">Active</th>
                            <th className="text-left py-2 px-2 font-medium">Last Used</th>
                            <th className="text-right py-2 pl-4 font-medium">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {apiKeys.map((key) => (
                            <tr key={key.id} className="border-b last:border-0">
                              <td className="py-3 pr-4">
                                <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded ${ICON_COLORS[key.provider] || "bg-muted text-muted-foreground"}`}>
                                  {PROVIDER_ICONS[key.provider] || key.provider}
                                </span>
                              </td>
                              <td className="py-3 px-2 text-xs text-muted-foreground">
                                {key.modelName || "Default"}
                              </td>
                              <td className="py-3 px-2 text-center">
                                <Badge variant={key.scope === "workspace" ? "default" : "secondary"}>
                                  {key.scope === "workspace" ? "Workspace" : "User"}
                                </Badge>
                              </td>
                              <td className="py-3 px-2 text-center">
                                <button
                                  onClick={() => toggleApiKey(key.id, key.active)}
                                  className={`relative w-9 h-5 rounded-full transition-colors ${
                                    key.active ? "bg-primary" : "bg-muted"
                                  }`}
                                >
                                  <span
                                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                                      key.active ? "translate-x-4" : ""
                                    }`}
                                  />
                                </button>
                              </td>
                              <td className="py-3 px-2 text-xs text-muted-foreground">
                                {key.lastUsed
                                  ? new Date(key.lastUsed).toLocaleDateString()
                                  : "Never"}
                              </td>
                              <td className="py-3 pl-4 text-right">
                                <div className="flex items-center gap-1 justify-end">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => testApiKey(key.provider, "********", key.baseUrl || undefined, key.modelName || undefined)}
                                    title="Test connection"
                                  >
                                    <Check className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-destructive"
                                    onClick={() => deleteApiKey(key.id)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </BentoCard>
            </div>
          </div>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-background rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Add API Key</h3>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowAddModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
              <div>
                <label className="text-sm font-medium mb-1 block">Provider</label>
                <select
                  value={newKeyProvider}
                  onChange={(e) => setNewKeyProvider(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">API Key</label>
                <div className="relative">
                  <Input
                    type={showNewKey ? "text" : "password"}
                    placeholder="sk-..."
                    value={newKeyValue}
                    onChange={(e) => setNewKeyValue(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewKey(!showNewKey)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showNewKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Base URL <span className="text-muted-foreground font-normal">(optional)</span></label>
                <Input
                  placeholder="https://api.openai.com/v1"
                  value={newKeyBaseUrl}
                  onChange={(e) => setNewKeyBaseUrl(e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-1">Leave empty for provider default. Required for Custom provider.</p>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Model</label>
                {newKeyProvider === "custom" ? (
                  <Input
                    placeholder="Enter model name..."
                    value={newKeyModelName}
                    onChange={(e) => setNewKeyModelName(e.target.value)}
                  />
                ) : (
                  <select
                    value={newKeyModelName}
                    onChange={(e) => setNewKeyModelName(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Default (provider default)</option>
                    {(PROVIDER_MODELS[newKeyProvider] || []).map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                )}
                <p className="text-xs text-muted-foreground mt-1">Choose a model or leave as Default.</p>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">System Prompt <span className="text-muted-foreground font-normal">(optional)</span></label>
                <textarea
                  placeholder="You are a helpful CRM assistant..."
                  rows={3}
                  value={newKeySystemPrompt}
                  onChange={(e) => setNewKeySystemPrompt(e.target.value)}
                  className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Scope</label>
                <div className="flex gap-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="scope"
                      value="user"
                      checked={newKeyScope === "user"}
                      onChange={() => setNewKeyScope("user")}
                      className="h-4 w-4"
                    />
                    <span className="text-sm">My Keys</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="scope"
                      value="workspace"
                      checked={newKeyScope === "workspace"}
                      onChange={() => setNewKeyScope("workspace")}
                      className="h-4 w-4"
                    />
                    <span className="text-sm">Workspace Keys</span>
                  </label>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button variant="outline" onClick={() => setShowAddModal(false)}>Cancel</Button>
              <Button
                variant="secondary"
                onClick={() => testApiKey(newKeyProvider, newKeyValue, newKeyBaseUrl || undefined, newKeyModelName || undefined)}
                disabled={!newKeyValue.trim() || testingKey}
              >
                {testingKey ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                Test
              </Button>
              <Button onClick={addApiKey} disabled={!newKeyValue.trim()}>
                <Plus className="h-4 w-4 mr-1" />
                Add
              </Button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}