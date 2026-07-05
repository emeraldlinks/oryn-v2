import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import fs from "fs";
import path from "path";

export default function PluginDevPage() {
  const mdPath = path.join(process.cwd(), "docs", "plugin-development.md");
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
