import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import type { ChatMessage, ProviderConfig, ActionContext, ConsentMode, IntentResult, SequenceStep } from "@/lib/ai/types";
import { requiresConsent } from "@/lib/ai/types";
import { parseIntent, determineNextStep } from "@/lib/ai/intent";
import { getSystemPrompt, executeAction, isForbidden } from "@/lib/ai/actions";
import { chat, chatStream, PROVIDER_MODELS, truncateHistory } from "@/lib/ai/providers";

const PROVIDERS_LIST = [
  { value: "openai", label: "OpenAI" },
  { value: "grok", label: "Grok (xAI)" },
  { value: "deepseek", label: "DeepSeek" },
  { value: "claude", label: "Claude (Anthropic)" },
  { value: "qwen", label: "Qwen (Alibaba)" },
  { value: "kimi", label: "Kimi (Moonshot)" },
  { value: "nvidia", label: "NVIDIA NIM" },
  { value: "huggingface", label: "HuggingFace" },
  { value: "opencode", label: "OpenCode" },
  { value: "custom", label: "Custom" },
];

export async function GET() {
  return NextResponse.json({ providers: PROVIDERS_LIST, models: PROVIDER_MODELS });
}

function sseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

async function getSessionData(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;
  return {
    userId: Number(session.user.id),
    workspaceId: Number((session.user as any).workspaceId),
    role: String(session.user.role),
    userEmail: String(session.user.email || ""),
    canUseStaffManagement: Boolean((session.user as any).canUseStaffManagement),
    canUseInventory: Boolean((session.user as any).canUseInventory),
  };
}

async function getActiveApiKey(workspaceId: number, provider: string, userId: number) {
  // Prefer a user-specific key
  const userKey = await db.AIApiKey.query()
    .where("workspaceId", "=", workspaceId)
    .where("provider", "=", provider)
    .where("active", "=", true)
    .where("scope", "=", "user")
    .where("userId", "=", userId)
    .first();

  if (userKey) return userKey;

  // Fall back to the workspace-wide key
  return db.AIApiKey.query()
    .where("workspaceId", "=", workspaceId)
    .where("provider", "=", provider)
    .where("active", "=", true)
    .where("scope", "=", "workspace")
    .first();
}

function buildProviderConfig(record: any): ProviderConfig {
  return {
    provider: record.provider,
    apiKey: record.apiKey,
    baseUrl: record.baseUrl || undefined,
    modelName: record.modelName || undefined,
    systemPrompt: record.systemPrompt || undefined,
  };
}

async function getOrCreateConversation(
  workspaceId: number,
  userId: number,
  conversationId: string | undefined,
  message: string,
  provider: string
) {
  if (conversationId) {
    const conv = await db.AIConversation.get({
      id: Number(conversationId),
      workspaceId,
      userId,
    });
    return conv; // may be null — callers must check
  }
  return db.AIConversation.insert({
    workspaceId,
    userId,
    title: message.slice(0, 200),
    messages: { messages: [] },
    provider,
    status: "active",
  });
}

async function* generateResponseStream(
  ctx: ActionContext,
  providerConfig: ProviderConfig,
  history: ChatMessage[],
  actionExecuted: { type: string; result: unknown } | null,
  actionError: string | null,
  conversation: any,
  apiKeyRecord: any,
) {
  const { userRole, canUseStaffManagement, canUseInventory } = ctx;

  // Truncate history to fit within model context window
  const model = providerConfig.modelName || "gpt-4o";
  history = truncateHistory(history, model, 8192);

  const systemPrompt = providerConfig.systemPrompt ||
    getSystemPrompt(userRole, canUseStaffManagement, canUseInventory);

  const streamMessages: ChatMessage[] = [
    {
      role: "system",
      content: systemPrompt + "\n\nYou are now generating a friendly, natural-language response.",
    },
    ...history.slice(0, -1),
  ];

  if (actionExecuted) {
    const resultStr = typeof actionExecuted.result === "string"
      ? actionExecuted.result
      : JSON.stringify(actionExecuted.result, null, 2);
    streamMessages.push({
      role: "user",
      content: `I performed the action "${actionExecuted.type}". Here is the result:\n\`\`\`\n${resultStr.slice(0, 8000)}\n\`\`\`\n\nProvide a helpful summary of what happened based on this result. Keep it conversational and concise. Do not mention that you performed an action — just present the information naturally.`,
    });
  } else if (actionError) {
    streamMessages.push({
      role: "user",
      content: `The action failed with error: ${actionError}. Let the user know what went wrong and suggest alternatives.`,
    });
  } else {
    streamMessages.push(history[history.length - 1]);
  }

  let fullContent = "";
  const gen = await chatStream(streamMessages, providerConfig, {
    temperature: 0.7,
    maxTokens: 4096,
  });
  for await (const token of gen) {
    fullContent += token;
    yield { type: "token" as const, text: token };
  }

  const assistantMessage: ChatMessage = { role: "assistant", content: fullContent };
  history.push(assistantMessage);

  await db.AIConversation.update(
    { id: conversation.id },
    {
      messages: { messages: history } as unknown as Record<string, unknown>,
      title: conversation.title,
    }
  );

  await db.AIApiKey.update(
    { id: apiKeyRecord.id },
    { lastUsedAt: new Date().toISOString() }
  );

  yield {
    type: "done" as const,
    conversationId: conversation.id,
    content: fullContent,
    action: actionExecuted,
    actionError,
    provider: providerConfig.provider,
    model: providerConfig.modelName || "default",
  };
}

export async function POST(req: Request) {
  const body = await req.json();
  const {
    message,
    conversationId,
    provider = "openai",
    model,
    consentMode = "certain",
    consent,
    modifyConsent,
    imageUrl,
  } = body;
  const url = new URL(req.url);
  const stream = url.searchParams.get("stream") === "true" || body.stream === true;

  const sessionData = await getSessionData(req);
  if (!sessionData) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if ((!consent || !consent.action) && (!message || typeof message !== "string" || !message.trim())) {
    return NextResponse.json({ error: "Message is required" }, { status: 400 });
  }

  const { userId, workspaceId, role, userEmail, canUseStaffManagement, canUseInventory } = sessionData;

  const apiKeyRecord = await getActiveApiKey(workspaceId, provider, userId);
  if (!apiKeyRecord) {
    return NextResponse.json(
      { error: `No active API key configured for "${provider}". Add one in AI Settings.` },
      { status: 400 }
    );
  }

  const providerConfig = buildProviderConfig(apiKeyRecord);
  if (model) providerConfig.modelName = model;

  const conversationOrNull = await getOrCreateConversation(
    workspaceId, userId, conversationId,
    message || consent?.reply || "AI action",
    provider
  );
  if (!conversationOrNull) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }
  const conversation = conversationOrNull;

  const history = (Array.isArray(conversation.messages?.messages) ? conversation.messages.messages : []) as ChatMessage[];

  const ctx: ActionContext = {
    wsId: workspaceId,
    userId,
    userRole: role,
    userEmail,
    canUseStaffManagement,
    canUseInventory,
    consentMode: consentMode as ConsentMode,
  };

  async function handleStream() {
    const encoder = new TextEncoder();
    const streamable = new ReadableStream({
      async start(controller) {
        function send(event: string, data: unknown) {
          controller.enqueue(encoder.encode(sseEvent(event, data)));
        }

        try {
          // Phase 2: Consent follow-up
          if (consent && consent.action) {
            const actionType = consent.action;
            const actionParams = consent.params || {};
            const approved = consent.approved === true;

            if (approved) {
              send("status", { text: `⚡ Executing: ${actionType}...` });

              const actionLog = await db.AIAction.insert({
                workspaceId,
                userId,
                conversationId: conversation.id,
                actionType,
                actionPayload: actionParams,
                status: "pending",
              });

              let actionExecuted: { type: string; result: unknown } | null = null;
              let actionError: string | null = null;

              try {
                const resultData = await executeAction(actionType, actionParams, ctx);
                await db.AIAction.update(
                  { id: actionLog?.id, workspaceId },
                  { status: "completed", result: resultData as Record<string, unknown> }
                );
                actionExecuted = { type: actionType, result: resultData };
                send("status", { text: "✅ Action complete — generating response..." });
              } catch (err) {
                const msg = err instanceof Error ? err.message : "Action failed";
                await db.AIAction.update(
                  { id: actionLog?.id, workspaceId },
                  { status: "failed", errorMessage: msg }
                );
                actionError = msg;
                send("status", { text: `❌ Action failed — generating response...` });
              }

              for await (const event of generateResponseStream(
                ctx, providerConfig, history, actionExecuted, actionError,
                conversation, apiKeyRecord
              )) {
                if (event.type === "token") send("token", { text: event.text });
                else if (event.type === "done") send("done", event);
              }
            } else {
              send("status", { text: "⏭️ Action cancelled — generating response..." });

              history.push({
                role: "user",
                content: consent.reply || `The user declined to perform "${actionType}". Acknowledge this politely.`,
              });

              for await (const event of generateResponseStream(
                ctx, providerConfig, history, null, null,
                conversation, apiKeyRecord
              )) {
                if (event.type === "token") send("token", { text: event.text });
                else if (event.type === "done") send("done", event);
              }
            }

            controller.close();
            return;
          }

          // Phase 2b: Consent modification request
          if (modifyConsent && modifyConsent.originalAction && modifyConsent.message) {
            const modPrompt = `The user was presented with a proposed action and wants to modify it.

Original action: ${modifyConsent.originalAction}
Original params: ${JSON.stringify(modifyConsent.originalParams || {})}

The user said: "${modifyConsent.message}"

Respond with one of:
1. A modified action:
   {"type":"action","action":"ACTION_TYPE","params":{...},"reply":"Brief explanation of what changed"}
2. A conversational response explaining why the action can't be modified:
   {"type":"conversation","reply":"Your natural language response"}

Only respond with valid JSON. The reply should explain what was changed or why.`;

            const modMessage: ChatMessage = { role: "user", content: modifyConsent.message };
            history.push(modMessage);

            // Save user message to conversation
            await db.AIConversation.update(
              { id: conversation.id },
              { messages: history as unknown as Record<string, unknown> }
            );

            try {
              const modModel = providerConfig.modelName || "gpt-4o";
              const modMessages = truncateHistory(
                [{ role: "system", content: modPrompt }, ...history],
                modModel,
                4096
              );

              const modResult = await chat(
                modMessages,
                providerConfig,
                { temperature: 0.2, maxTokens: 2048 }
              );

              let json: Record<string, unknown> | null = null;
              const content = modResult.content.trim();
              const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
              const jsonStr = jsonMatch?.[1] || content;
              try { json = JSON.parse(jsonStr); } catch {
                const fb = content.indexOf("{");
                const lb = content.lastIndexOf("}");
                if (fb !== -1 && lb > fb) { try { json = JSON.parse(content.slice(fb, lb + 1)); } catch {} }
              }

              if (json && json.type === "action" && typeof json.action === "string") {
                const needsConsent = requiresConsent(
                  json.action as string,
                  (consentMode as ConsentMode) || "certain"
                );

                const reply = (json.reply as string) || `I've updated the action.`;

                send("consent", {
                  action: json.action,
                  params: (json.params as Record<string, unknown>) || {},
                  reply,
                  conversationId: conversation.id,
                });
                send("awaiting_consent", {});

                const assistantMsg: ChatMessage = { role: "assistant", content: reply };
                history.push(assistantMsg);
                await db.AIConversation.update(
                  { id: conversation.id },
                  { messages: history as unknown as Record<string, unknown> }
                );
              } else {
                const reply = (json?.reply as string) || content;
                send("status", { text: "Thinking about your request..." });

                for await (const event of generateResponseStream(
                  ctx, providerConfig, history, null, null,
                  conversation, apiKeyRecord
                )) {
                  if (event.type === "token") send("token", { text: event.text });
                  else if (event.type === "done") send("done", event);
                }
              }
            } catch (err) {
              const msg = err instanceof Error ? err.message : "Modification failed";
              send("error", { error: msg });
            }

            controller.close();
            return;
          }

          // Phase 1: Initial request
          if (message && typeof message === "string" && message.trim()) {
            const enhancedMessage = imageUrl
              ? `[User attached an image. Use extract_from_image action with imageUrl: "${imageUrl}" to analyze it.]\n\n${message}`
              : message;
            const userMessage: ChatMessage = { role: "user", content: enhancedMessage };
            history.push(userMessage);
          }

          if (!message || !message.trim()) {
            controller.close();
            return;
          }

          send("status", { text: "Analyzing your request..." });

          const intent = await parseIntent(history, providerConfig, ctx);

          // ─── Handle Sequence (multi-step workflow) ───
          if (intent.type === "sequence" && intent.steps && intent.steps.length > 0) {
            send("plan", { steps: intent.steps.map((s) => ({ action: s.action, reply: s.reply })) });

            const assistantReply: ChatMessage = { role: "assistant", content: intent.reply };
            history.push(assistantReply);

            let allSucceeded = true;

            for (let i = 0; i < intent.steps.length; i++) {
              const step = intent.steps[i];
              send("step_start", { index: i, action: step.action, reply: step.reply });
              send("status", { text: `Step ${i + 1}/${intent.steps.length}: ${step.reply || step.action}...` });

              const stepLog = await db.AIAction.insert({
                workspaceId, userId, conversationId: conversation.id,
                actionType: step.action, actionPayload: step.params, status: "pending",
              });

              try {
                const resultData = await executeAction(step.action, step.params, ctx);
                await db.AIAction.update(
                  { id: stepLog?.id, workspaceId },
                  { status: "completed", result: resultData as Record<string, unknown> }
                );
                step.status = "completed";
                step.result = resultData;
                send("step_complete", { index: i, action: step.action, result: resultData });

                // Re-prompt LLM to determine the next step
                send("status", { text: `Step ${i + 1} done — planning next...` });
                const nextStep = await determineNextStep(
                  history,
                  { step: i + 1, action: step.action, result: resultData },
                  providerConfig,
                  ctx
                );

                if (nextStep.type === "sequence" && nextStep.steps) {
                  // LLM wants to add more steps — insert them
                  intent.steps.splice(i + 1, 0, ...nextStep.steps.map((s) => ({ ...s, status: "pending" as const })));
                  send("plan_update", { steps: nextStep.steps.map((s) => ({ action: s.action, reply: s.reply })) });
                } else if (nextStep.type === "workflow_done" || nextStep.type === "conversation") {
                  // Workflow complete — break out
                  intent.summary = nextStep.summary || nextStep.reply;
                  // Inject the final summary into the last assistant message
                  const finalMsg = history.findLast((m) => m.role === "assistant");
                  if (finalMsg) finalMsg.content += "\n\n" + (nextStep.reply || "");
                  send("status", { text: "✅ Workflow complete — generating summary..." });
                  // Mark remaining as skipped (not part of the status union — track separately)
                  for (let j = i + 1; j < intent.steps.length; j++) {
                    intent.steps[j].status = "failed";
                    intent.steps[j].error = "Skipped — workflow ended early";
                  }
                  allSucceeded = true;
                  // Generate final response
                  const allActions = intent.steps
                    .filter((s) => s.status === "completed")
                    .map((s) => ({ type: s.action, result: s.result }));
                  for await (const event of generateResponseStream(
                    ctx, providerConfig, history, allActions[allActions.length - 1] || null, null,
                    conversation, apiKeyRecord
                  )) {
                    if (event.type === "token") send("token", { text: event.text });
                    else if (event.type === "done") send("done", { ...event, workflow: { steps: intent.steps } });
                  }
                  controller.close();
                  return;
                }
              } catch (err) {
                const msg = err instanceof Error ? err.message : "Action failed";
                await db.AIAction.update(
                  { id: stepLog?.id, workspaceId },
                  { status: "failed", errorMessage: msg }
                );
                step.status = "failed";
                step.error = msg;
                allSucceeded = false;
                send("step_error", { index: i, action: step.action, error: msg });
                send("status", { text: `❌ Step ${i + 1} failed: ${msg}` });

                // Ask LLM how to handle the failure
                const recoveryStep = await determineNextStep(
                  history,
                  { step: i + 1, action: step.action, result: {}, error: msg },
                  providerConfig,
                  ctx
                );

                if (recoveryStep.type === "sequence" && recoveryStep.steps) {
                  const remaining = intent.steps.slice(i + 1);
                  intent.steps = intent.steps.slice(0, i + 1).concat(recoveryStep.steps.map((s) => ({ ...s, status: "pending" as const })), remaining);
                  send("plan_update", { steps: recoveryStep.steps.map((s) => ({ action: s.action, reply: s.reply })) });
                } else {
                  // Cannot recover — break
                  break;
                }
              }
            }

            // Generate final response for the workflow
            const completedSteps = intent.steps.filter((s) => s.status === "completed");
            const lastAction = completedSteps.length > 0
              ? { type: completedSteps[completedSteps.length - 1].action, result: completedSteps[completedSteps.length - 1].result }
              : null;
            const workflowError = !allSucceeded ? `Step ${intent.steps.findIndex((s) => s.status === "failed") + 1} failed` : null;

            for await (const event of generateResponseStream(
              ctx, providerConfig, history, lastAction, workflowError,
              conversation, apiKeyRecord
            )) {
              if (event.type === "token") send("token", { text: event.text });
              else if (event.type === "done") send("done", { ...event, workflow: { steps: intent.steps } });
            }
            controller.close();
            return;
          }

          if (intent.type === "action" && intent.action) {
            if (isForbidden(intent.action)) {
              send("status", { text: "⛔ Action is not permitted" });

              history.push({
                role: "assistant",
                content: `I cannot perform that action. ${intent.action} is not permitted.`,
              });

              await db.AIConversation.update(
                { id: conversation.id },
                { messages: history as unknown as Record<string, unknown> }
              );

              send("done", {
                conversationId: conversation.id,
                content: `I cannot perform that action. ${intent.action} is not permitted.`,
                action: null,
                actionError: `Action "${intent.action}" is not permitted.`,
                provider: providerConfig.provider,
                model: providerConfig.modelName || "default",
              });
              controller.close();
              return;
            }

            const needsConsent = requiresConsent(intent.action, ctx.consentMode || "certain");

            if (needsConsent) {
              await db.AIConversation.update(
                { id: conversation.id },
                { messages: history as unknown as Record<string, unknown> }
              );

              send("consent", {
                action: intent.action,
                params: intent.params || {},
                reply: intent.reply || `I'd like to perform: ${intent.action}`,
                conversationId: conversation.id,
              });
              send("awaiting_consent", {});
              controller.close();
              return;
            }

            send("status", { text: `⚡ Executing: ${intent.action}...` });

            const actionLog = await db.AIAction.insert({
              workspaceId, userId, conversationId: conversation.id,
              actionType: intent.action, actionPayload: intent.params || {}, status: "pending",
            });

            let actionExecuted: { type: string; result: unknown } | null = null;
            let actionError: string | null = null;

            try {
              const resultData = await executeAction(intent.action, intent.params || {}, ctx);
              await db.AIAction.update(
                { id: actionLog?.id, workspaceId },
                { status: "completed", result: resultData as Record<string, unknown> }
              );
              actionExecuted = { type: intent.action, result: resultData };
              send("status", { text: "✅ Action complete — generating response..." });
            } catch (err) {
              const msg = err instanceof Error ? err.message : "Action failed";
              await db.AIAction.update(
                { id: actionLog?.id, workspaceId },
                { status: "failed", errorMessage: msg }
              );
              actionError = msg;
              send("status", { text: `❌ Action failed — generating response...` });
            }

            for await (const event of generateResponseStream(
              ctx, providerConfig, history, actionExecuted, actionError,
              conversation, apiKeyRecord
            )) {
              if (event.type === "token") send("token", { text: event.text });
              else if (event.type === "done") send("done", event);
            }
          } else {
            // Conversation-only (no action)
            for await (const event of generateResponseStream(
              ctx, providerConfig, history, null, null,
              conversation, apiKeyRecord
            )) {
              if (event.type === "token") send("token", { text: event.text });
              else if (event.type === "done") send("done", event);
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "AI request failed";
          history.push({ role: "assistant", content: `Error: ${msg}` });
          await db.AIConversation.update(
            { id: conversation.id },
            { messages: history as unknown as Record<string, unknown> }
          );
          send("error", { error: msg });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(streamable, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }

  if (stream) {
    return handleStream();
  }

  // Non-streaming fallback
  const enhancedMsg = imageUrl
    ? `[User attached an image. Use extract_from_image action with imageUrl: "${imageUrl}" to analyze it.]\n\n${message || ""}`
    : (message || "");
  const userMessage: ChatMessage = { role: "user", content: enhancedMsg };
  history.push(userMessage);

  try {
    const intent = await parseIntent(history, providerConfig, ctx);

    const assistantMessage: ChatMessage = { role: "assistant", content: intent.reply };
    let actionExecuted: { type: string; result: unknown } | null = null;
    let actionError: string | null = null;

    // Handle sequences in non-streaming mode
    if (intent.type === "sequence" && intent.steps && intent.steps.length > 0) {
      const results: { action: string; result: unknown; error?: string }[] = [];
      for (let i = 0; i < intent.steps.length; i++) {
        const step = intent.steps[i];
        const stepLog = await db.AIAction.insert({
          workspaceId, userId, conversationId: conversation.id,
          actionType: step.action, actionPayload: step.params, status: "pending",
        });
        try {
          const resultData = await executeAction(step.action, step.params, ctx);
          await db.AIAction.update(
            { id: stepLog?.id, workspaceId },
            { status: "completed", result: resultData as Record<string, unknown> }
          );
          results.push({ action: step.action, result: resultData });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Action failed";
          await db.AIAction.update(
            { id: stepLog?.id, workspaceId },
            { status: "failed", errorMessage: msg }
          );
          results.push({ action: step.action, result: {}, error: msg });
          actionError = msg;
          break;
        }
      }
      actionExecuted = results.length > 0 ? { type: intent.steps[0].action, result: results } : null;
    } else if (intent.type === "action" && intent.action) {
      if (isForbidden(intent.action)) {
        actionError = `Action "${intent.action}" is not permitted.`;
        intent.reply = `I cannot perform that action. ${actionError}`;
      } else {
        const actionLog = await db.AIAction.insert({
          workspaceId, userId, conversationId: conversation.id,
          actionType: intent.action, actionPayload: intent.params || {}, status: "pending",
        });
        try {
          const resultData = await executeAction(intent.action, intent.params || {}, ctx);
          await db.AIAction.update(
            { id: actionLog?.id, workspaceId },
            { status: "completed", result: resultData as Record<string, unknown> }
          );
          actionExecuted = { type: intent.action, result: resultData };
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Action failed";
          await db.AIAction.update(
            { id: actionLog?.id, workspaceId },
            { status: "failed", errorMessage: msg }
          );
          actionError = msg;
        }
      }
    }

    history.push(assistantMessage);
    await db.AIConversation.update(
      { id: conversation.id },
      { messages: history as unknown as Record<string, unknown>, title: conversation.title }
    );
    await db.AIApiKey.update({ id: apiKeyRecord.id }, { lastUsedAt: new Date().toISOString() });

    return NextResponse.json({
      id: conversation.id, reply: intent.reply,
      action: actionExecuted, actionError,
      provider: providerConfig.provider, model: providerConfig.modelName || "default",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "AI request failed";
    history.push({ role: "assistant", content: `Error: ${msg}` });
    await db.AIConversation.update(
      { id: conversation.id }, { messages: history as unknown as Record<string, unknown> }
    );
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}