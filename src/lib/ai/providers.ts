import type { ChatMessage, ChatOptions, ChatResponse, ProviderConfig } from "./types";

const PROVIDER_DEFAULTS: Record<string, { baseUrl: string; model: string }> = {
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o" },
  grok: { baseUrl: "https://api.x.ai/v1", model: "grok-2" },
  deepseek: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  nvidia: { baseUrl: "https://integrate.api.nvidia.com/v1", model: "meta/llama-3.1-405b-instruct" },
  claude: { baseUrl: "https://api.anthropic.com/v1", model: "claude-3-5-sonnet-20241022" },
  qwen: { baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-max" },
  kimi: { baseUrl: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k" },
  huggingface: { baseUrl: "https://api-inference.huggingface.co/v1", model: "mistralai/Mistral-7B-Instruct-v0.3" },
  opencode: { baseUrl: "https://api.opencode.ai/v1", model: "opencode-model" },
};

export const PROVIDER_MODELS: Record<string, { value: string; label: string }[]> = {
  openai: [
    { value: "gpt-4o", label: "GPT-4o" },
    { value: "gpt-4o-mini", label: "GPT-4o Mini" },
    { value: "gpt-4-turbo", label: "GPT-4 Turbo" },
    { value: "gpt-4", label: "GPT-4" },
    { value: "gpt-3.5-turbo", label: "GPT-3.5 Turbo" },
    { value: "o1", label: "o1" },
    { value: "o1-mini", label: "o1 Mini" },
    { value: "o3-mini", label: "o3 Mini" },
  ],
  grok: [
    { value: "grok-2", label: "Grok 2" },
    { value: "grok-beta", label: "Grok Beta" },
  ],
  deepseek: [
    { value: "deepseek-chat", label: "DeepSeek Chat" },
    { value: "deepseek-reasoner", label: "DeepSeek Reasoner" },
  ],
  claude: [
    { value: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet" },
    { value: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
    { value: "claude-3-opus-20240229", label: "Claude 3 Opus" },
    { value: "claude-3-sonnet-20240229", label: "Claude 3 Sonnet" },
    { value: "claude-3-haiku-20240307", label: "Claude 3 Haiku" },
  ],
  qwen: [
    { value: "qwen-max", label: "Qwen Max" },
    { value: "qwen-plus", label: "Qwen Plus" },
    { value: "qwen-turbo", label: "Qwen Turbo" },
  ],
  kimi: [
    { value: "moonshot-v1-8k", label: "Moonshot v1 8K" },
    { value: "moonshot-v1-32k", label: "Moonshot v1 32K" },
    { value: "moonshot-v1-128k", label: "Moonshot v1 128K" },
  ],
  nvidia: [
    { value: "meta/llama-3.1-405b-instruct", label: "Llama 3.1 405B" },
    { value: "meta/llama-3.1-70b-instruct", label: "Llama 3.1 70B" },
    { value: "meta/llama-3.1-8b-instruct", label: "Llama 3.1 8B" },
    { value: "mistralai/mistral-7b-instruct-v0.3", label: "Mistral 7B" },
    { value: "nvidia/nemotron-4-340b-instruct", label: "Nemotron 4 340B" },
  ],
  huggingface: [
    { value: "mistralai/Mistral-7B-Instruct-v0.3", label: "Mistral 7B Instruct" },
    { value: "HuggingFaceH4/zephyr-7b-beta", label: "Zephyr 7B" },
    { value: "microsoft/phi-2", label: "Phi 2" },
    { value: "google/gemma-7b-it", label: "Gemma 7B IT" },
    { value: "meta-llama/Llama-2-7b-chat-hf", label: "Llama 2 7B Chat" },
  ],
  opencode: [
    { value: "opencode-model", label: "OpenCode Model" },
  ],
  custom: [],
};

// Context window sizes per model (in tokens)
// Values sourced from official provider documentation
const CONTEXT_WINDOWS: Record<string, number> = {
  // OpenAI
  "gpt-4o": 128_000,
  "gpt-4o-mini": 128_000,
  "gpt-4-turbo": 128_000,
  "gpt-4": 8_192,
  "gpt-3.5-turbo": 16_385,
  "o1": 200_000,
  "o1-mini": 128_000,
  "o3-mini": 200_000,
  // Grok
  "grok-2": 131_072,
  "grok-beta": 131_072,
  // DeepSeek
  "deepseek-chat": 128_000,
  "deepseek-reasoner": 128_000,
  // Claude
  "claude-3-5-sonnet-20241022": 200_000,
  "claude-3-5-haiku-20241022": 200_000,
  "claude-3-opus-20240229": 200_000,
  "claude-3-sonnet-20240229": 200_000,
  "claude-3-haiku-20240307": 200_000,
  // Qwen
  "qwen-max": 32_768,
  "qwen-plus": 131_072,
  "qwen-turbo": 1_000_000,
  // Kimi
  "moonshot-v1-8k": 8_192,
  "moonshot-v1-32k": 32_768,
  "moonshot-v1-128k": 131_072,
  // NVIDIA / Llama
  "meta/llama-3.1-405b-instruct": 131_072,
  "meta/llama-3.1-70b-instruct": 131_072,
  "meta/llama-3.1-8b-instruct": 131_072,
  "mistralai/mistral-7b-instruct-v0.3": 32_768,
  "nvidia/nemotron-4-340b-instruct": 4_096,
  // HuggingFace
  "mistralai/Mistral-7B-Instruct-v0.3": 32_768,
  "HuggingFaceH4/zephyr-7b-beta": 32_768,
  "microsoft/phi-2": 2_048,
  "google/gemma-7b-it": 8_192,
  "meta-llama/Llama-2-7b-chat-hf": 4_096,
  // OpenCode
  "opencode-model": 128_000,
};

export function getContextWindow(model: string): number {
  return CONTEXT_WINDOWS[model] || 128_000;
}

// Rough token estimation (4 chars ≈ 1 token)
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Truncate conversation history to fit within the model's context window.
 * Keeps the system prompt, preserves the most recent messages, and drops
 * the oldest non-system messages when the estimated token count exceeds
 * the available budget.
 *
 * @param messages   Full message history
 * @param model      Model identifier (e.g., "gpt-4o", "claude-3-5-sonnet-...")
 * @param reserved   Tokens to reserve for the response + any extra content (default 4096)
 * @param maxTokens  Optional override for the context window size
 */
export function truncateHistory(
  messages: ChatMessage[],
  model: string,
  reserved = 4096,
  maxTokens?: number
): ChatMessage[] {
  const contextWindow = maxTokens || getContextWindow(model);
  const budget = contextWindow - reserved;
  if (budget <= 0) return messages.slice(0, 1); // system only

  const systemMessages = messages.filter((m) => m.role === "system");
  const nonSystem = messages.filter((m) => m.role !== "system");

  let systemTokens = 0;
  for (const sm of systemMessages) {
    systemTokens += estimateTokens(sm.content);
  }
  for (const sm of systemMessages) {
    systemTokens += estimateTokens(
      typeof sm.content === "string" ? sm.content : JSON.stringify(sm.content)
    );
  }

  let available = budget - systemTokens;

  // Count from the end — always keep the most recent messages
  const kept: ChatMessage[] = [];
  for (let i = nonSystem.length - 1; i >= 0; i--) {
    const msg = nonSystem[i];
    const content = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
    const tokens = estimateTokens(content);
    if (tokens <= available) {
      kept.unshift(msg);
      available -= tokens;
    } else if (kept.length === 0) {
      // Always keep at least the last message (truncate its content if needed)
      kept.unshift({ ...msg, content: content.slice(0, Math.max(0, available * 4)) });
      break;
    } else {
      break;
    }
  }

  return [...systemMessages, ...kept];
}

function buildUrl(config: ProviderConfig): string {
  const defaults = PROVIDER_DEFAULTS[config.provider];
  const base = config.baseUrl || defaults?.baseUrl || "https://api.openai.com/v1";
  return `${base.replace(/\/+$/, "")}/chat/completions`;
}

function buildModel(config: ProviderConfig): string {
  return config.modelName || PROVIDER_DEFAULTS[config.provider]?.model || "gpt-4o";
}

function buildHeaders(config: ProviderConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  switch (config.provider) {
    case "claude":
      headers["x-api-key"] = config.apiKey;
      headers["anthropic-version"] = "2023-06-01";
      break;
    default:
      headers["Authorization"] = `Bearer ${config.apiKey}`;
  }

  return headers;
}

function buildBody(
  config: ProviderConfig,
  messages: ChatMessage[],
  options: ChatOptions
): Record<string, unknown> {
  const model = buildModel(config);

  if (config.provider === "claude") {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const chatMessages = messages.filter((m) => m.role !== "system");
    return {
      model,
      system,
      messages: chatMessages,
      max_tokens: options.maxTokens || 2048,
      temperature: options.temperature ?? 0.7,
    };
  }

  return {
    model,
    messages,
    max_tokens: options.maxTokens || 2048,
    temperature: options.temperature ?? 0.7,
  };
}

function parseResponse(config: ProviderConfig, raw: any): string {
  if (config.provider === "claude") {
    return raw.content?.[0]?.text || raw.content || "";
  }
  return raw.choices?.[0]?.message?.content || "";
}

function buildStreamBody(
  config: ProviderConfig,
  messages: ChatMessage[],
  options: ChatOptions
): Record<string, unknown> {
  return { ...buildBody(config, messages, options), stream: true };
}

function parseStreamChunk(config: ProviderConfig, chunk: string): string | null {
  if (chunk === "[DONE]" || chunk.startsWith("[DONE]")) return null;
  try {
    const parsed = JSON.parse(chunk);
    if (config.provider === "claude") {
      if (parsed.type === "content_block_delta" && parsed.delta?.text) return parsed.delta.text;
      return null;
    }
    return parsed.choices?.[0]?.delta?.content || null;
  } catch {
    return null;
  }
}

async function* iterateStream(
  response: Response,
  config: ProviderConfig
): AsyncGenerator<string> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Response body not readable");

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data: ")) continue;
      const data = trimmed.slice(6);
      const token = parseStreamChunk(config, data);
      if (token !== null) yield token;
    }
  }

  if (buffer.trim()) {
    const trimmed = buffer.trim();
    if (trimmed.startsWith("data: ")) {
      const data = trimmed.slice(6);
      const token = parseStreamChunk(config, data);
      if (token !== null) yield token;
    }
  }
}

export async function chatStream(
  messages: ChatMessage[],
  config: ProviderConfig,
  options: ChatOptions = {}
): Promise<AsyncGenerator<string>> {
  const url = buildUrl(config);
  const headers = buildHeaders(config);
  const body = buildStreamBody(config, messages, options);

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `Provider ${config.provider} returned ${response.status}: ${errorBody || response.statusText}`
    );
  }

  return iterateStream(response, config);
}

export async function chat(
  messages: ChatMessage[],
  config: ProviderConfig,
  options: ChatOptions = {}
): Promise<ChatResponse> {
  const url = buildUrl(config);
  const headers = buildHeaders(config);
  const body = buildBody(config, messages, options);

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `Provider ${config.provider} returned ${response.status}: ${errorBody || response.statusText}`
    );
  }

  const raw = await response.json();
  const content = parseResponse(config, raw);

  return {
    content,
    provider: config.provider,
    model: buildModel(config),
  };
}
