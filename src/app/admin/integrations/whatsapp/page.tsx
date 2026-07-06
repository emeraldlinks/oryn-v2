"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, MessageSquare, CheckCircle, XCircle } from "lucide-react";

interface WhatsAppSettings {
  configured: boolean;
  phoneNumberId?: string;
  businessPhoneNumber?: string;
  active?: boolean;
  webhookVerifiedAt?: string;
  verifyToken?: string;
}

export default function WhatsAppPage() {
  const [settings, setSettings] = useState<WhatsAppSettings>({ configured: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    phoneNumberId: "",
    accessToken: "",
    businessPhoneNumber: "",
    verifyToken: "",
    webhookSecret: "",
  });

  const [sendForm, setSendForm] = useState({
    to: "",
    message: "",
  });

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    try {
      const res = await fetch("/api/integrations/whatsapp/settings");
      const data = await res.json();
      setSettings(data);
      if (data.configured) {
        setForm({
          phoneNumberId: data.phoneNumberId || "",
          accessToken: "",
          businessPhoneNumber: data.businessPhoneNumber || "",
          verifyToken: data.verifyToken || "",
          webhookSecret: "",
        });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/integrations/whatsapp/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      await loadSettings();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDisconnect() {
    setSaving(true);
    try {
      await fetch("/api/integrations/whatsapp/settings", { method: "DELETE" });
      setSettings({ configured: false });
      setForm({ phoneNumberId: "", accessToken: "", businessPhoneNumber: "", verifyToken: "", webhookSecret: "" });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTest() {
    setSending(true);
    setSendResult(null);
    setError(null);
    try {
      const res = await fetch("/api/integrations/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: sendForm.to, type: "text", content: sendForm.message }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      setSendResult("Message sent successfully!");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const webhookUrl = settings.configured
    ? `${window.location.origin}/api/integrations/whatsapp/webhook?workspace_id=1`
    : "";

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <MessageSquare className="h-8 w-8 text-green-500" />
        <h1 className="text-2xl font-bold">WhatsApp Integration</h1>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {settings.configured && settings.webhookVerifiedAt && (
        <Alert className="border-green-500 bg-green-50 dark:bg-green-950">
          <CheckCircle className="h-4 w-4 text-green-500" />
          <AlertDescription className="text-green-700 dark:text-green-300">
            Webhook verified at {new Date(settings.webhookVerifiedAt).toLocaleString()}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Meta WhatsApp Cloud API</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            This integration uses Meta's WhatsApp Cloud API directly — no Twilio or third-party service required.
            You need a Meta Business account with WhatsApp access.
          </p>

          <div className="space-y-3">
            <div>
              <Label>Phone Number ID</Label>
              <Input
                value={form.phoneNumberId}
                onChange={(e) => setForm({ ...form, phoneNumberId: e.target.value })}
                placeholder="From Meta Business Manager > WhatsApp > API Setup"
              />
            </div>
            <div>
              <Label>Access Token</Label>
              <Input
                type="password"
                value={form.accessToken}
                onChange={(e) => setForm({ ...form, accessToken: e.target.value })}
                placeholder="System user or permanent token"
              />
              {settings.configured && (
                <p className="text-xs text-muted-foreground mt-1">Leave blank to keep existing token</p>
              )}
            </div>
            <div>
              <Label>Business Phone Number</Label>
              <Input
                value={form.businessPhoneNumber}
                onChange={(e) => setForm({ ...form, businessPhoneNumber: e.target.value })}
                placeholder="e.g. 15551234567"
              />
            </div>
            <div>
              <Label>Verify Token</Label>
              <Input
                value={form.verifyToken}
                onChange={(e) => setForm({ ...form, verifyToken: e.target.value })}
                placeholder="A random string for webhook verification"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Set this in Meta Developer Portal {'>'} Webhook {'>'} Verify Token
              </p>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {settings.configured ? "Update" : "Save Configuration"}
            </Button>
            {settings.configured && (
              <Button variant="destructive" onClick={handleDisconnect} disabled={saving}>
                Disconnect
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {settings.configured && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Webhook URL</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  Configure this URL in Meta Developer Portal &gt; WhatsApp &gt; Webhook:
                </p>
                <code className="block p-3 bg-muted rounded text-sm break-all">{webhookUrl}</code>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Send Test Message</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Send a test WhatsApp message to verify your configuration. The recipient must have opted in.
              </p>
              <div className="space-y-3">
                <div>
                  <Label>Recipient Phone Number</Label>
                  <Input
                    value={sendForm.to}
                    onChange={(e) => setSendForm({ ...sendForm, to: e.target.value })}
                    placeholder="e.g. 15551234567"
                  />
                </div>
                <div>
                  <Label>Message</Label>
                  <Input
                    value={sendForm.message}
                    onChange={(e) => setSendForm({ ...sendForm, message: e.target.value })}
                    placeholder="Hello from Oryn!"
                  />
                </div>
              </div>
              {sendResult && (
                <Alert className="border-green-500 bg-green-50 dark:bg-green-950">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <AlertDescription>{sendResult}</AlertDescription>
                </Alert>
              )}
              <Button onClick={handleSendTest} disabled={sending || !sendForm.to || !sendForm.message}>
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Send Test
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
