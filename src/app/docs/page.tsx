import Link from "next/link";
import { ArrowRight, BookOpen, Code2, Puzzle, Globe, FileText } from "lucide-react";

const sections = [
  {
    title: "Plugin Development Guide",
    desc: "Full SDK reference — creating plugins, registering hooks/actions/triggers, PluginContext API, AI integration, MCP server, marketplace publishing.",
    href: "/docs/plugin-development",
    icon: Puzzle,
  },
  {
    title: "Example Plugins",
    desc: "Ready-to-run examples: Hello World, Order Tagger, Loyalty Program, Analytics Dashboard, Support AI bot.",
    href: "/docs/examples/plugins/hello-world",
    icon: Code2,
  },
  {
    title: "API Reference",
    desc: "REST API endpoints, webhook events, authentication, rate limits, and SDK documentation.",
    href: "/help",
    icon: Globe,
  },
];

export default function DocsHomePage() {
  return (
    <div>
      <div className="mb-12">
        <h1 className="text-3xl font-bold text-foreground mb-3">Oryn Documentation</h1>
        <p className="text-muted-foreground max-w-2xl">
          Everything you need to build on Oryn — from plugin development SDK to API reference and community marketplace.
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.href}
              href={s.href}
              className="group p-6 rounded-xl border bg-card hover:shadow-md hover:border-blue-200 transition-all duration-200"
            >
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center mb-4 group-hover:bg-blue-100 transition-colors">
                <Icon className="w-5 h-5 text-blue-600" />
              </div>
              <h2 className="text-lg font-semibold text-foreground mb-2 group-hover:text-blue-600 transition-colors">
                {s.title}
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              <div className="mt-4 text-sm text-blue-600 font-medium flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                Read more <ArrowRight className="w-3 h-3" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
