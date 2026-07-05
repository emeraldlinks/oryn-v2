import type { ChatMessage, ProviderConfig, IntentResult, SequenceStep, ActionContext } from "./types";
import { chat, truncateHistory } from "./providers";
import { getSystemPrompt } from "./actions";

export async function parseIntent(
  messages: ChatMessage[],
  config: ProviderConfig,
  ctx: ActionContext
): Promise<IntentResult> {
  const systemPrompt = config.systemPrompt || getSystemPrompt(
    ctx.userRole,
    ctx.canUseStaffManagement,
    ctx.canUseInventory
  );

  const truncated = truncateHistory(
    [{ role: "system", content: systemPrompt }, ...messages],
    config.modelName || "gpt-4o",
    8192
  );

  const response = await chat(truncated, config, {
    temperature: 0.2,
    maxTokens: 4096,
  });

  const content = response.content.trim();
  return parseJsonResponse(content);
}

export async function determineNextStep(
  history: ChatMessage[],
  lastResult: { step: number; action: string; result: unknown; error?: string },
  config: ProviderConfig,
  ctx: ActionContext
): Promise<IntentResult> {
  const systemPrompt = config.systemPrompt || getSystemPrompt(
    ctx.userRole,
    ctx.canUseStaffManagement,
    ctx.canUseInventory
  );

  const continuationPrompt = `You are executing a multi-step workflow. Here is the result of the last step:

Step ${lastResult.step}: ${lastResult.action}
Result: ${JSON.stringify(lastResult.result).slice(0, 4000)}
${lastResult.error ? `Error: ${lastResult.error}` : ""}

You have two options:
1. **Continue the workflow** — return the next step:
   {"type":"sequence","reply":"Brief explanation of what's happening...","steps":[{"action":"ACTION_TYPE","params":{...},"reply":"What this step does"}]}

2. **Finish the workflow** — return a summary:
   {"type":"workflow_done","reply":"Summary of everything that was completed...","summary":"Full summary for the user"}

Only respond with valid JSON. The reply should be conversational and explain what's happening.`;

  const allMessages: ChatMessage[] = [
    { role: "system", content: systemPrompt + "\n\n" + continuationPrompt },
    ...history,
  ];

  const truncated = truncateHistory(allMessages, config.modelName || "gpt-4o", 8192);

  const response = await chat(truncated, config, {
    temperature: 0.3,
    maxTokens: 4096,
  });

  const content = response.content.trim();
  return parseJsonResponse(content);
}

function parseJsonResponse(content: string): IntentResult {
  let json: Record<string, unknown> | null = null;

  const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  const jsonStr = jsonMatch?.[1] || content;

  try {
    json = JSON.parse(jsonStr);
  } catch {
    const firstBrace = content.indexOf("{");
    const lastBrace = content.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        json = JSON.parse(content.slice(firstBrace, lastBrace + 1));
      } catch {}
    }
  }

  if (json) {
    if (json.type === "sequence" && Array.isArray(json.steps) && json.steps.length > 0) {
      const steps: SequenceStep[] = json.steps.map((s: any) => ({
        action: s.action || "unknown",
        params: s.params || {},
        reply: s.reply || "",
        status: "pending",
      }));
      return {
        type: "sequence",
        steps,
        reply: (json.reply as string) || "Starting workflow...",
      };
    }

    if (json.type === "workflow_done" || json.type === "conversation") {
      return {
        type: "workflow_done",
        reply: (json.reply as string) || content,
        summary: (json.summary as string) || (json.reply as string) || content,
      };
    }

    if (json.type === "action" && typeof json.action === "string") {
      return {
        type: "action",
        action: json.action as string,
        params: (json.params as Record<string, unknown>) || {},
        reply: (json.reply as string) || "Processing your request...",
      };
    }
  }

  return {
    type: "conversation",
    reply: content,
  };
}
