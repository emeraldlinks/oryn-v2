"use client";

import { useState, useEffect } from "react";
import { DashboardShell } from "@/components/dashboards/dashboard-shell";
import { BentoCard } from "@/components/shared/bento-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Save, Mail, RefreshCw, CheckCircle2, XCircle } from "lucide-react";

export default function EmailSettingsPage() {
  const [loading, setLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message?: string } | null>(null);
  const [config, setConfig] = useState<any>({
    smtpHost: "", smtpPort: 587, smtpUser: "", smtpPass: "",
    fromName: "", fromEmail: "", useEnvFallback: false,
    imapHost: "", imapPort: 993, imapSecure: true, imapUser: "", imapPass: "",
  });

  useEffect(() => {
    fetch("/api/admin/settings/email")
      .then((r) => r.json())
      .then((d) => { if (d && d.smtpHost) setConfig(d); })
      .catch(() => {});
  }, []);

  async function save() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings/email", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (res.ok) toast.success("Email settings saved");
      else toast.error("Failed to save");
    } catch { toast.error("Network error"); } finally { setLoading(false); }
  }

  async function testConnection() {
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/settings/email/test", { method: "POST" });
      const data = await res.json();
      setTestResult(data);
    } catch {
      setTestResult({ success: false, message: "Network error" });
    } finally { setTestLoading(false); }
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Email Settings</h1>
          <p className="text-muted-foreground">Configure SMTP for sending emails from the AI assistant and system</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-1">
            <h3 className="font-medium">SMTP Outgoing</h3>
            <p className="text-sm text-muted-foreground">Used to send emails, reports, and notifications</p>
          </div>
          <div className="lg:col-span-2 space-y-4">
            <BentoCard>
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium mb-1 block">SMTP Host</label>
                    <Input placeholder="smtp.gmail.com" value={config.smtpHost} onChange={(e) => setConfig({ ...config, smtpHost: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Port</label>
                    <Input type="number" placeholder="587" value={config.smtpPort} onChange={(e) => setConfig({ ...config, smtpPort: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Username</label>
                    <Input placeholder="your@email.com" value={config.smtpUser} onChange={(e) => setConfig({ ...config, smtpUser: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Password / App Password</label>
                    <Input type="password" placeholder="********" value={config.smtpPass} onChange={(e) => setConfig({ ...config, smtpPass: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">From Name</label>
                    <Input placeholder="Your Business Name" value={config.fromName} onChange={(e) => setConfig({ ...config, fromName: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">From Email</label>
                    <Input placeholder="noreply@yourdomain.com" value={config.fromEmail} onChange={(e) => setConfig({ ...config, fromEmail: e.target.value })} />
                  </div>
                </div>
              </div>
            </BentoCard>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-1">
            <h3 className="font-medium">IMAP Incoming (Optional)</h3>
            <p className="text-sm text-muted-foreground">For reading inbox and syncing email</p>
          </div>
          <div className="lg:col-span-2">
            <BentoCard>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium mb-1 block">IMAP Host</label>
                  <Input placeholder="imap.gmail.com" value={config.imapHost} onChange={(e) => setConfig({ ...config, imapHost: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Port</label>
                  <Input type="number" placeholder="993" value={config.imapPort} onChange={(e) => setConfig({ ...config, imapPort: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">IMAP User</label>
                  <Input value={config.imapUser} onChange={(e) => setConfig({ ...config, imapUser: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">IMAP Password</label>
                  <Input type="password" value={config.imapPass} onChange={(e) => setConfig({ ...config, imapPass: e.target.value })} />
                </div>
              </div>
            </BentoCard>
          </div>
        </div>

        {testResult && (
          <BentoCard>
            <div className="flex items-center gap-3">
              {testResult.success ? (
                <CheckCircle2 className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              <div>
                <p className="text-sm font-medium">{testResult.success ? "Connected successfully" : "Connection failed"}</p>
                {testResult.message && <p className="text-xs text-muted-foreground">{testResult.message}</p>}
              </div>
            </div>
          </BentoCard>
        )}

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={testConnection} disabled={testLoading}>
            {testLoading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
            Test Connection
          </Button>
          <Button onClick={save} disabled={loading} size="lg">
            <Save className="mr-2 h-4 w-4" /> Save Email Settings
          </Button>
        </div>
      </div>
    </DashboardShell>
  );
}
