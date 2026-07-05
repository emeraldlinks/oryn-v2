"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Search,
  LogOut,
  User,
  Settings,
  Loader2,
  X,
  Mail,
  CheckCircle,
  AlertTriangle,
  Info,
  Bot,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface SearchResult {
  type: string;
  id: number;
  label: string;
  url: string;
  match: string;
}

interface Notification {
  id: number;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

const typeIcons: Record<string, typeof Bell> = {
  message: Mail,
  deal: CheckCircle,
  alert: AlertTriangle,
  info: Info,
};

export function Topbar() {
  const { user } = useAuth();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const unread = notifications.filter((n) => !n.readAt).length;

  const [aiProvider, setAiProvider] = useState("openai");
  const [aiModel, setAiModel] = useState("");
  const [providersList, setProvidersList] = useState<{ value: string; label: string }[]>([]);
  const [modelsMap, setModelsMap] = useState<Record<string, { value: string; label: string }[]>>({});
  const [providersLoading, setProvidersLoading] = useState(true);
  const providerRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<HTMLDivElement>(null);
  const [showProviderPicker, setShowProviderPicker] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);

  useEffect(() => {
    const savedProvider = localStorage.getItem("ai_provider");
    const savedModel = localStorage.getItem("ai_model");
    if (savedProvider) setAiProvider(savedProvider);
    if (savedModel) setAiModel(savedModel);
    fetch("/api/ai/chat")
      .then((r) => r.json())
      .then((d) => {
        setProvidersList(d.providers || []);
        setModelsMap(d.models || {});
        setProvidersLoading(false);
      })
      .catch(() => setProvidersLoading(false));
  }, []);

  useEffect(() => {
    localStorage.setItem("ai_provider", aiProvider);
    dispatchEvent(new CustomEvent("ai-provider-change", { detail: aiProvider }));
  }, [aiProvider]);

  useEffect(() => {
    localStorage.setItem("ai_model", aiModel);
    dispatchEvent(new CustomEvent("ai-model-change", { detail: aiModel }));
  }, [aiModel]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (providerRef.current && !providerRef.current.contains(e.target as Node)) {
        setShowProviderPicker(false);
      }
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setShowModelPicker(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifs(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) {
        const data = await res.json();
        setNotifications(data);
        setUnreadCount(data.filter((n: Notification) => !n.readAt).length);
      }
    } catch {}
  }, []);

  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  function handleSearch(value: string) {
    setSearchQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (value.length < 2) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      setShowResults(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(value)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
  }

  function handleSelectResult(r: SearchResult) {
    setShowResults(false);
    setSearchQuery("");
    setSearchResults([]);
    router.push(r.url);
  }

  async function handleMarkRead(id: number) {
    try {
      await fetch("/api/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
    } catch {}
  }

  async function handleMarkAllRead() {
    try {
      await fetch("/api/notifications", { method: "PUT", body: JSON.stringify({ all: true }) });
      setNotifications((prev) =>
        prev.map((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() }))
      );
    } catch {}
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-6">
      <div className="flex-1 flex items-center gap-4">
        <div ref={searchRef} className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search contacts, deals, tickets..."
            className="pl-10 bg-muted/50 border-0"
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            onFocus={() => searchQuery.length >= 2 && setShowResults(true)}
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery("");
                setSearchResults([]);
                setShowResults(false);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {showResults && (
            <div className="absolute top-full mt-2 w-full rounded-lg border bg-card shadow-xl overflow-hidden">
              {searching ? (
                <div className="flex items-center justify-center p-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : searchResults.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground text-center">
                  No results found
                </p>
              ) : (
                <div>
                  {searchResults.map((r, i) => (
                    <button
                      key={`${r.type}-${r.id}-${i}`}
                      onClick={() => handleSelectResult(r)}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/50 transition-colors border-b last:border-0"
                    >
                      <span className="text-xs font-medium text-muted-foreground uppercase min-w-[60px]">
                        {r.type}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{r.label}</p>
                        {r.match && (
                          <p className="text-xs text-muted-foreground truncate">
                            {r.match}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div ref={providerRef} className="relative">
          <button
            onClick={() => setShowProviderPicker(!showProviderPicker)}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border/60 hover:bg-muted/50 transition-colors text-xs"
          >
            <Bot className="h-3.5 w-3.5 text-primary" />
            <span className="font-medium max-w-[80px] truncate">
              {providersList.find((p) => p.value === aiProvider)?.label || aiProvider}
            </span>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>

          {showProviderPicker && (
            <div className="absolute right-0 top-full mt-1.5 w-44 rounded-lg border bg-card shadow-xl overflow-hidden z-50">
              {providersLoading ? (
                <div className="flex items-center justify-center p-3">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <div>
                  <div className="px-3 py-1.5 border-b">
                    <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">AI Provider</p>
                  </div>
                  {providersList.map((p) => (
                    <button
                      key={p.value}
                      onClick={() => { setAiProvider(p.value); setShowProviderPicker(false); }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted/50 transition-colors ${
                        aiProvider === p.value ? "bg-primary/5 font-medium text-primary" : ""
                      }`}
                    >
                      <Bot className={`h-3 w-3 ${aiProvider === p.value ? "text-primary" : "text-muted-foreground"}`} />
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div ref={modelRef} className="relative">
          <button
            onClick={() => setShowModelPicker(!showModelPicker)}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border/60 hover:bg-muted/50 transition-colors text-xs"
          >
            <span className="font-medium max-w-[90px] truncate">
              {aiModel
                ? (modelsMap[aiProvider]?.find((m) => m.value === aiModel)?.label || aiModel)
                : "Default Model"}
            </span>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>

          {showModelPicker && (
            <div className="absolute right-0 top-full mt-1.5 w-48 rounded-lg border bg-card shadow-xl overflow-hidden z-50">
              <div className="px-3 py-1.5 border-b">
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Model</p>
              </div>
              <button
                onClick={() => { setAiModel(""); setShowModelPicker(false); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted/50 transition-colors ${
                  !aiModel ? "bg-primary/5 font-medium text-primary" : ""
                }`}
              >
                Default (auto)
              </button>
              {(modelsMap[aiProvider] || []).map((m) => (
                <button
                  key={m.value}
                  onClick={() => { setAiModel(m.value); setShowModelPicker(false); }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted/50 transition-colors ${
                    aiModel === m.value ? "bg-primary/5 font-medium text-primary" : ""
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div ref={notifRef} className="relative">
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            onClick={() => setShowNotifs(!showNotifs)}
          >
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-medium text-destructive-foreground">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Button>

          {showNotifs && (
            <div className="absolute right-0 top-full mt-2 w-80 rounded-lg border bg-card shadow-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b">
                <h3 className="text-sm font-semibold">Notifications</h3>
                {unread > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-xs text-primary hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground text-center">
                    No notifications yet
                  </p>
                ) : (
                  notifications.slice(0, 20).map((n) => {
                    const Icon = typeIcons[n.type] || Info;
                    return (
                      <button
                        key={n.id}
                        onClick={() => handleMarkRead(n.id)}
                        className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-muted/50 transition-colors border-b last:border-0 ${
                          !n.readAt ? "bg-muted/30" : ""
                        }`}
                      >
                        <Icon className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">{n.title}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {n.body}
                          </p>
                          <p className="text-[10px] text-muted-foreground mt-1">
                            {new Date(n.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        {!n.readAt && (
                          <span className="h-2 w-2 rounded-full bg-primary shrink-0 mt-2" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative h-9 w-9 rounded-full">
              <Avatar className="h-9 w-9">
                <AvatarImage src={user?.image || ""} />
                <AvatarFallback>
                  {user?.name?.charAt(0)?.toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56" align="end" forceMount>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium leading-none">{user?.name}</p>
                <p className="text-xs leading-none text-muted-foreground">
                  {user?.email}
                </p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/admin/settings")}>
              <User className="mr-2 h-4 w-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push("/admin/settings")}>
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/login" })}>
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
