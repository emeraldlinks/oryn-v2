"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { DashboardShell } from "@/components/dashboards/dashboard-shell";
import { BentoCard } from "@/components/shared/bento-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, Users, DollarSign, Ticket, UserCircle, Package, ExternalLink } from "lucide-react";
import { toast } from "sonner";

interface SearchResults {
  contacts: any[];
  deals: any[];
  tickets: any[];
  employees: any[];
  items: any[];
}

export default function SearchPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryParam = searchParams.get("q") || "";
  const [query, setQuery] = useState(queryParam);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (queryParam) {
      setQuery(queryParam);
      doSearch(queryParam);
    }
  }, [queryParam]);

  async function doSearch(q: string) {
    if (!q.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`);
      if (res.ok) setResults(await res.json());
      else toast.error("Search failed");
    } catch {
      toast.error("Search request failed");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    router.push(`/admin/search?q=${encodeURIComponent(query.trim())}`);
  }

  const totalResults = results
    ? results.contacts.length + results.deals.length + results.tickets.length + results.employees.length + results.items.length
    : 0;

  function EntityCard({ entity, type, href }: { entity: any; type: string; href: string }) {
    const labels: Record<string, { icon: any; color: string }> = {
      contact: { icon: Users, color: "text-blue-600 bg-blue-100" },
      deal: { icon: DollarSign, color: "text-green-600 bg-green-100" },
      ticket: { icon: Ticket, color: "text-purple-600 bg-purple-100" },
      employee: { icon: UserCircle, color: "text-orange-600 bg-orange-100" },
      item: { icon: Package, color: "text-emerald-600 bg-emerald-100" },
    };
    const l = labels[type] || { icon: Search, color: "text-muted-foreground bg-muted" };
    const Icon = l.icon;
    const name = entity.firstName
      ? `${entity.firstName} ${entity.lastName || ""}`
      : entity.name || entity.title || entity.subject || "Unknown";

    return (
      <a
        href={href}
        className="flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/40 transition-colors group"
      >
        <div className={`h-8 w-8 rounded-lg ${l.color} flex items-center justify-center`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{name}</p>
          <p className="text-xs text-muted-foreground truncate">{entity.email || entity.sku || entity.description || ""}</p>
        </div>
        <ExternalLink className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
      </a>
    );
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Search</h1>
          <p className="text-muted-foreground">Search across contacts, deals, tickets, employees, and inventory</p>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2 max-w-xl">
          <Input
            placeholder="Search your workspace..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1"
          />
          <Button type="submit" disabled={!query.trim() || loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Search
          </Button>
        </form>

        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {searched && !loading && totalResults === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <Search className="h-8 w-8 mx-auto mb-3 opacity-50" />
            <p>No results found for "{queryParam}"</p>
          </div>
        )}

        {results && !loading && totalResults > 0 && (
          <div className="space-y-6">
            <p className="text-sm text-muted-foreground">{totalResults} result{totalResults !== 1 ? "s" : ""} for "{queryParam}"</p>

            {results.contacts.length > 0 && (
              <BentoCard title="Contacts" icon={Users}>
                <div className="space-y-2">
                  {results.contacts.map((c: any) => (
                    <EntityCard key={c.id} entity={c} type="contact" href={`/admin/crm/contacts?id=${c.id}`} />
                  ))}
                </div>
              </BentoCard>
            )}

            {results.deals.length > 0 && (
              <BentoCard title="Deals" icon={DollarSign}>
                <div className="space-y-2">
                  {results.deals.map((d: any) => (
                    <EntityCard key={d.id} entity={d} type="deal" href={`/admin/crm/deals?id=${d.id}`} />
                  ))}
                </div>
              </BentoCard>
            )}

            {results.tickets.length > 0 && (
              <BentoCard title="Tickets" icon={Ticket}>
                <div className="space-y-2">
                  {results.tickets.map((t: any) => (
                    <EntityCard key={t.id} entity={t} type="ticket" href={`/admin/tickets?id=${t.id}`} />
                  ))}
                </div>
              </BentoCard>
            )}

            {results.employees.length > 0 && (
              <BentoCard title="Employees" icon={UserCircle}>
                <div className="space-y-2">
                  {results.employees.map((e: any) => (
                    <EntityCard key={e.id} entity={e} type="employee" href={`/admin/staff/employees?id=${e.id}`} />
                  ))}
                </div>
              </BentoCard>
            )}

            {results.items.length > 0 && (
              <BentoCard title="Inventory Items" icon={Package}>
                <div className="space-y-2">
                  {results.items.map((i: any) => (
                    <EntityCard key={i.id} entity={i} type="item" href={`/admin/inventory/items?id=${i.id}`} />
                  ))}
                </div>
              </BentoCard>
            )}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
