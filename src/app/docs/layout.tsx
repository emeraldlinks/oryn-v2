import Link from "next/link";
import { BookOpen, ChevronRight, Menu, X, Search } from "lucide-react";

const navItems = [
  { label: "Overview", href: "/docs" },
  { label: "Plugin Development Guide", href: "/docs/plugin-development" },
  { label: "Examples", children: [
    { label: "Hello World", href: "/docs/examples/plugins/hello-world" },
    { label: "Order Tagger", href: "/docs/examples/plugins/order-tagger" },
    { label: "Loyalty Program", href: "/docs/examples/plugins/loyalty-program" },
    { label: "Analytics Dashboard", href: "/docs/examples/plugins/analytics-dashboard" },
    { label: "Support AI", href: "/docs/examples/plugins/support-ai" },
  ]},
];

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      {/* Top bar */}
      <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur-xl">
        <div className="max-w-8xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/docs" className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <BookOpen className="w-4 h-4 text-blue-600" />
            Oryn Docs
          </Link>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <Link href="/" className="hover:text-foreground transition-colors">Home</Link>
            <Link href="/docs" className="hover:text-foreground transition-colors font-medium text-foreground">Docs</Link>
            <Link href="/help" className="hover:text-foreground transition-colors">Help</Link>
          </div>
        </div>
      </header>
      <div className="max-w-8xl mx-auto flex">
        {/* Sidebar */}
        <aside className="hidden lg:block w-64 flex-shrink-0 border-r min-h-[calc(100vh-3.5rem)] p-4 sticky top-14 self-start">
          <nav className="space-y-1">
            {navItems.map((item) => (
              <div key={item.label}>
                {item.href ? (
                  <Link
                    href={item.href}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    <ChevronRight className="w-3 h-3" />
                    {item.label}
                  </Link>
                ) : (
                  <div className="px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-4 mb-1">
                    {item.label}
                  </div>
                )}
                {item.children?.map((child) => (
                  <Link
                    key={child.href}
                    href={child.href}
                    className="flex items-center gap-2 px-3 py-1.5 ml-4 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    {child.label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        {/* Content */}
        <main className="flex-1 min-w-0 p-6 lg:p-10">
          {children}
        </main>
      </div>
    </div>
  );
}
