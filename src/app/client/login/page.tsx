"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Key, User, Shield, Eye, EyeOff } from "lucide-react";
import { setClientAuth } from "../layout";

export default function ClientLoginPage() {
  const router = useRouter();
  const [shortId, setShortId] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showCode, setShowCode] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!shortId.trim() || !accessCode.trim()) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/client/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shortId: shortId.trim(), accessCode: accessCode.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials");
        return;
      }

      setClientAuth(data.token, data.contact);
      router.replace("/client");
    } catch {
      setError("Connection failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-muted/30 to-background p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 mb-4">
            <Shield className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-2xl font-bold">Client Portal</h1>
          <p className="text-sm text-muted-foreground mt-1">Enter your access credentials to continue</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label className="text-sm font-medium flex items-center gap-2">
              <User className="h-3.5 w-3.5 text-muted-foreground" />
              Client ID
            </label>
            <input
              type="text"
              placeholder="e.g. aB3xK9mP"
              value={shortId}
              onChange={(e) => setShortId(e.target.value)}
              disabled={loading}
              className="w-full h-11 rounded-xl border border-input bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 font-mono tracking-wider uppercase"
              autoComplete="off"
              maxLength={16}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium flex items-center gap-2">
              <Key className="h-3.5 w-3.5 text-muted-foreground" />
              Access Code
            </label>
            <div className="relative">
              <input
                type={showCode ? "text" : "password"}
                placeholder="Enter your access code"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                disabled={loading}
                className="w-full h-11 rounded-xl border border-input bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 font-mono tracking-wider"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => setShowCode(!showCode)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-xl px-4 py-3">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={!shortId.trim() || !accessCode.trim() || loading}
            className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Shield className="h-4 w-4" />
            )}
            {loading ? "Signing in..." : "Access Portal"}
          </button>
        </form>

        <p className="text-center text-xs text-muted-foreground mt-6">
          This portal is for clients of the business.
        </p>
      </div>
    </div>
  );
}
