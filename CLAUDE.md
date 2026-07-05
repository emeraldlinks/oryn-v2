# Oryn v2 — Mastra Migration

This is a fresh scaffold of Oryn CRM v2 using Next.js 16 + Mastra.

## Quick Start (on PC with PostgreSQL)
```bash
npm install
npm install @mastra/core@latest @mastra/ai-sdk@latest @mastra/memory@latest @mastra/postgres@latest ai @ai-sdk/react zod
npx slintorm generate && npx slintorm migrate
npm run dev
```

## Migration Tasks (in order)

### 1. Initialize Mastra properly
Run `npx mastra@latest init` and select OpenAI as provider. This sets up `src/mastra/` properly with the correct config.

### 2. Create PostgreSQL storage
Replace the placeholder in `src/mastra/index.ts` with PostgresStore.

### 3. Convert action handlers to Mastra tools
Each file in `src/mastra/tools/` should export tool definitions using `createTool()`.
Reference: `src/lib/ai/actions.ts` for the original action handlers.
See `AGENTS.md` for detailed tool examples.

### 4. Register all tools on the agent
Update `src/mastra/agents/oryn-agent.ts` to import and register all tools.

### 5. Wire chat route
Update `src/app/api/ai/chat/route.ts` to use `handleChatStream()` from `@mastra/ai-sdk`.

### 6. Convert plugins to Skills
Move plugin instructions to `src/mastra/skills/` following the agentskills.io spec.
Keep `plugins/` and `src/lib/plugin-sdk/`, `src/lib/plugin-system/` for webhook/background tasks.

### 7. Update marketplace UI
Update `src/app/admin/marketplace/page.tsx` to list skills alongside plugins.

### 8. Remove obsolete files
Delete `src/lib/ai/` after migration is complete.

## Key Architecture
- Mastra agent: `src/mastra/agents/oryn-agent.ts`
- Mastra tools: `src/mastra/tools/*.ts`
- Mastra skills: `src/mastra/skills/*/SKILL.md`
- Chat API: `src/app/api/ai/chat/route.ts`
- DB models: `src/models/*.ts`
- Plugin system: `plugins/` + `src/lib/plugin-sdk/` + `src/lib/plugin-system/`

## Mastra Provider Model Strings
- `openai/gpt-4o`, `openai/gpt-4o-mini`
- `anthropic/claude-sonnet-4-6`, `anthropic/claude-opus-4-7`
- `google/gemini-2.5-flash`
- `xai/grok-4.3`
- `deepseek/deepseek-chat`
