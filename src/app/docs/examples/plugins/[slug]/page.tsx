import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import fs from "fs";
import path from "path";
import { notFound } from "next/navigation";

const SLUG_MAP: Record<string, string> = {
  "hello-world": "hello-world",
  "order-tagger": "order-tagger",
  "loyalty-program": "loyalty-program",
  "analytics-dashboard": "analytics-dashboard",
  "support-ai": "support-ai",
};

export async function generateStaticParams() {
  return Object.keys(SLUG_MAP).map((slug) => ({ slug }));
}

export default async function ExamplePluginPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dirName = SLUG_MAP[slug];
  if (!dirName) notFound();

  const mdPath = path.join(process.cwd(), "docs", "examples", "plugins", dirName, "README.md");
  if (!fs.existsSync(mdPath)) notFound();

  const content = fs.readFileSync(mdPath, "utf-8");

  return (
    <div className="max-w-3xl">
      <div className="markdown-content">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {content}
        </ReactMarkdown>
      </div>
    </div>
  );
}
