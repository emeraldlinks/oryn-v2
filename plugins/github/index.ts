import { OrynPlugin } from "@/lib/plugin-sdk";
import type { PluginManifest, PluginContext } from "@/lib/plugin-sdk/types";

const GITHUB_API = "https://api.github.com";

export const manifest: PluginManifest = {
  name: "github",
  displayName: "GitHub",
  version: "1.0.0",
  description: "Link tickets to GitHub issues, push project updates, and automate development workflows. Create issues from support tickets automatically.",
  author: "Oryn",
  permissions: ["tickets:read", "tickets:write", "projects:read", "tasks:read"],
  actions: [
    {
      name: "create_issue",
      displayName: "Create Issue",
      description: "Create a GitHub issue in a repository",
      inputFields: [
        { key: "owner", label: "Repository Owner", type: "text", required: true, placeholder: "my-org" },
        { key: "repo", label: "Repository Name", type: "text", required: true, placeholder: "my-repo" },
        { key: "title", label: "Issue Title", type: "text", required: true },
        { key: "body", label: "Issue Body", type: "textarea", required: false },
        { key: "labels", label: "Labels (comma-separated)", type: "text", required: false },
      ],
    },
    {
      name: "create_comment",
      displayName: "Create Issue Comment",
      description: "Add a comment to a GitHub issue",
      inputFields: [
        { key: "owner", label: "Repository Owner", type: "text", required: true },
        { key: "repo", label: "Repository Name", type: "text", required: true },
        { key: "issueNumber", label: "Issue Number", type: "text", required: true },
        { key: "body", label: "Comment Body", type: "textarea", required: true },
      ],
    },
    {
      name: "list_issues",
      displayName: "List Issues",
      description: "List GitHub issues with optional filters",
      inputFields: [
        { key: "owner", label: "Repository Owner", type: "text", required: true },
        { key: "repo", label: "Repository Name", type: "text", required: true },
        { key: "state", label: "State", type: "select", required: false, options: [{ label: "Open", value: "open" }, { label: "Closed", value: "closed" }, { label: "All", value: "all" }] },
        { key: "labels", label: "Labels (comma-separated)", type: "text", required: false },
      ],
    },
  ],
  triggers: [],
  auth: [{
    type: "bearer_token",
    label: "Personal Access Token",
    description: "GitHub personal access token with repo scope",
    fields: [{ key: "token", label: "Token", type: "password", required: true, placeholder: "ghp_xxxxxxxxxxxxxxxxxxxx" }],
  }],
};

export default class GitHubPlugin extends OrynPlugin {
  manifest = manifest;

  async onLoad(context: PluginContext): Promise<void> {
    context.log("GitHub plugin loaded", "info");

    this.registerAction("create_issue", async (ctx, params) => {
      const body: Record<string, unknown> = { title: params.title };
      if (params.body) body.body = params.body;
      if (params.labels) body.labels = String(params.labels).split(",").map((s: string) => s.trim());
      const res = await ctx.http.post(
        `${GITHUB_API}/repos/${params.owner}/${params.repo}/issues`,
        body,
        { headers: { Accept: "application/vnd.github.v3+json" } }
      );
      if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${JSON.stringify(res.data)}`);
      const d = res.data as any;
      return { issueNumber: d.number, htmlUrl: d.html_url, state: d.state };
    });

    this.registerAction("create_comment", async (ctx, params) => {
      const res = await ctx.http.post(
        `${GITHUB_API}/repos/${params.owner}/${params.repo}/issues/${params.issueNumber}/comments`,
        { body: params.body },
        { headers: { Accept: "application/vnd.github.v3+json" } }
      );
      if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${JSON.stringify(res.data)}`);
      return { id: (res.data as any).id, htmlUrl: (res.data as any).html_url };
    });

    this.registerAction("list_issues", async (ctx, params) => {
      const qp = new URLSearchParams();
      if (params.state) qp.set("state", params.state as string);
      if (params.labels) qp.set("labels", params.labels as string);
      const qs = qp.toString();
      const res = await ctx.http.get(
        `${GITHUB_API}/repos/${params.owner}/${params.repo}/issues${qs ? `?${qs}` : ""}`,
        { headers: { Accept: "application/vnd.github.v3+json" } }
      );
      if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${JSON.stringify(res.data)}`);
      return { issues: res.data as any[] };
    });
  }

  async onInstall(context: PluginContext): Promise<void> {
    context.log("GitHub plugin installed. Configure a Personal Access Token in connection settings, then use GitHub actions in your flows.", "info");
  }

  async onUnload(_context: PluginContext): Promise<void> {
  }
}
