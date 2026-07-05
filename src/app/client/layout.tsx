"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { DashboardShell } from "@/components/dashboards/dashboard-shell";

const CLIENT_TOKEN_KEY = "oryn_client_token";
const CLIENT_CONTACT_KEY = "oryn_client_contact";

export function getClientToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(CLIENT_TOKEN_KEY);
}

export function getClientContact(): any | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(CLIENT_CONTACT_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function setClientAuth(token: string, contact: any) {
  localStorage.setItem(CLIENT_TOKEN_KEY, token);
  localStorage.setItem(CLIENT_CONTACT_KEY, JSON.stringify(contact));
}

export function clearClientAuth() {
  localStorage.removeItem(CLIENT_TOKEN_KEY);
  localStorage.removeItem(CLIENT_CONTACT_KEY);
}

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getClientToken();
    if (pathname === "/client/login") {
      setChecking(false);
      setAuthed(!!token);
      return;
    }
    if (!token) {
      router.replace("/client/login");
    } else {
      setAuthed(true);
      setChecking(false);
    }
  }, [pathname, router]);

  if (checking) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!authed && pathname !== "/client/login") {
    return null;
  }

  return <DashboardShell>{children}</DashboardShell>;
}
