"use client";

import { useState, useEffect } from "react";
import { DashboardShell } from "@/components/dashboards/dashboard-shell";
import { BentoCard } from "@/components/shared/bento-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Save, Building2, Upload } from "lucide-react";

export default function CompanySettingsPage() {
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<any>({});
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings/company")
      .then((r) => r.json())
      .then((d) => {
        setProfile(d);
        if (d.logoBase64) setLogoPreview(`data:image/png;base64,${d.logoBase64}`);
        else if (d.logoUrl) setLogoPreview(d.logoUrl);
      })
      .catch(() => {});
  }, []);

  function handleLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      setProfile((p: any) => ({ ...p, logoBase64: base64 }));
      setLogoPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  async function save() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings/company", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      if (res.ok) toast.success("Company profile saved");
      else toast.error("Failed to save");
    } catch { toast.error("Network error"); } finally { setLoading(false); }
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Company Profile</h1>
          <p className="text-muted-foreground">Your company branding for documents, emails, and letterheads</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-1">
            <h3 className="font-medium">Branding</h3>
            <p className="text-sm text-muted-foreground">Logo, colors, and company identity</p>
          </div>
          <div className="lg:col-span-2">
            <BentoCard>
              <div className="space-y-4">
                <div className="flex items-center gap-6">
                  <div className="h-20 w-20 rounded-lg border-2 border-dashed flex items-center justify-center overflow-hidden bg-muted/30">
                    {logoPreview ? (
                      <img src={logoPreview} alt="Logo" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <Building2 className="h-8 w-8 text-muted-foreground" />
                    )}
                  </div>
                  <div>
                    <label className="cursor-pointer">
                      <div className="flex items-center gap-2 text-sm text-primary font-medium">
                        <Upload className="h-4 w-4" /> Upload Logo
                      </div>
                      <input type="file" accept="image/*" className="hidden" onChange={handleLogo} />
                    </label>
                    <p className="text-xs text-muted-foreground mt-1">PNG, JPG, SVG. Max 2MB</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Company Name</label>
                    <Input value={profile.companyName || ""} onChange={(e) => setProfile({ ...profile, companyName: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Tagline</label>
                    <Input value={profile.tagline || ""} onChange={(e) => setProfile({ ...profile, tagline: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Brand Color</label>
                    <div className="flex gap-2">
                      <input type="color" value={profile.brandColor || "#2563eb"} onChange={(e) => setProfile({ ...profile, brandColor: e.target.value })} className="h-10 w-16 rounded border cursor-pointer" />
                      <Input value={profile.brandColor || ""} onChange={(e) => setProfile({ ...profile, brandColor: e.target.value })} className="flex-1" />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Website</label>
                    <Input value={profile.website || ""} onChange={(e) => setProfile({ ...profile, website: e.target.value })} />
                  </div>
                </div>
              </div>
            </BentoCard>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-1">
            <h3 className="font-medium">Contact Info</h3>
            <p className="text-sm text-muted-foreground">Public contact details</p>
          </div>
          <div className="lg:col-span-2">
            <BentoCard>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium mb-1 block">Phone</label>
                  <Input value={profile.phone || ""} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Email</label>
                  <Input value={profile.email || ""} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label className="text-sm font-medium mb-1 block">Address</label>
                  <Input value={profile.address || ""} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
                </div>
              </div>
            </BentoCard>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-1">
            <h3 className="font-medium">Letterhead</h3>
            <p className="text-sm text-muted-foreground">Appears on PDFs, reports, and documents</p>
          </div>
          <div className="lg:col-span-2">
            <BentoCard>
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Letterhead Title</label>
                    <Input value={profile.letterheadTitle || ""} onChange={(e) => setProfile({ ...profile, letterheadTitle: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Logo Alignment</label>
                    <select className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" value={profile.letterheadLogoAlign || "left"} onChange={(e) => setProfile({ ...profile, letterheadLogoAlign: e.target.value })}>
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium mb-1 block">Subtitle</label>
                    <Input value={profile.letterheadSubtitle || ""} onChange={(e) => setProfile({ ...profile, letterheadSubtitle: e.target.value })} />
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium mb-1 block">Footer</label>
                    <Input value={profile.letterheadFooter || ""} onChange={(e) => setProfile({ ...profile, letterheadFooter: e.target.value })} />
                  </div>
                </div>
              </div>
            </BentoCard>
          </div>
        </div>

        <div className="flex justify-end">
          <Button onClick={save} disabled={loading} size="lg">
            <Save className="mr-2 h-4 w-4" /> Save Company Profile
          </Button>
        </div>
      </div>
    </DashboardShell>
  );
}
