<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

## Key Breaking Changes (v16)
- `params` is now a Promise in route handlers and server pages
- `middleware.ts` is deprecated → use `proxy.ts`
- `useFormState` → `useActionState`
- `revalidateTag(tag)` → `revalidateTag(tag, profile)` (requires 2nd arg)
<!-- END:nextjs-agent-rules -->

# Oryn v2 — Mastra Migration Guide

## Context
This is a freshly scaffolded Next.js 16 project (`oryn-v2`) with source files copied from the original Oryn CRM. The goal is to rebuild the AI system using **Mastra** as the AI framework, replacing the custom `lib/ai/` system with Mastra agents, tools, workflows, and skills.

## Architecture Decision
- **Mastra replaces `lib/ai/` entirely** — the custom agent loop, action handlers, chat streaming, consent system, and context management
- **Skills replace plugins where possible** — plugin actions become Mastra tools grouped into Skills; the marketplace sells Skills instead of plugins
- **Plugin system is preserved** for things Skills can't handle (hooks, triggers, lifecycle events, non-agent integrations like Slack webhooks)
- **Everything else stays** — Next.js pages, API routes, models, lib utilities (except `lib/ai/`), components, auth, proxy

## Current State (files already copied)
- `src/app/` — All pages, API routes, admin panels, landing page
- `src/components/` — All React components
- `src/lib/` — All utilities (except `lib/ai/` needs migration)
- `src/models/` — All SlintORM database models
- `src/hooks/` — Custom React hooks
- `src/types/` — TypeScript types
- `plugins/` — Plugin system (preserved)
- `proxy.ts` — Next.js 16 proxy (middleware replacement)
- `slintorm.config.js` — Database config

## Step 1: Install Dependencies
Run on your PC (has Node.js + PostgreSQL):
```bash
cd oryn-v2
npm install
npm install @mastra/core@latest @mastra/ai-sdk@latest @mastra/memory@latest @mastra/core/tools ai @ai-sdk/react zod
```

Check `node_modules/@mastra/` exists after install.

## Step 2: Database Setup
```bash
npx slintorm generate
npx slintorm migrate
```
This creates all tables defined in `src/models/`.

## Step 3: Create Mastra Entry Point
**File: `src/mastra/index.ts`**
```typescript
import { Mastra } from '@mastra/core'
import { LibSQLStore } from '@mastra/libsql'
import { Memory } from '@mastra/memory'
import { orynAgent } from './agents/oryn-agent'

// Use PostgreSQL for storage when available:
// import { PostgresStore } from '@mastra/postgres'
// const storage = new PostgresStore({ connectionString: process.env.DATABASE_URL })

const storage = new LibSQLStore({
  id: 'oryn-storage',
  url: process.env.DATABASE_URL || 'file:./mastra.db',
})

export const mastra = new Mastra({
  agents: { orynAgent },
  storage,
})
```

## Step 4: Convert Action Handlers to Mastra Tools
Each handler in `src/lib/ai/actions.ts` becomes a Mastra `createTool()`.

**Example — Contact tool:**
**File: `src/mastra/tools/contact-tools.ts`**
```typescript
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { db } from '@/lib/db'

export const listContacts = createTool({
  id: 'list-contacts',
  description: 'Search and list CRM contacts',
  inputSchema: z.object({
    search: z.string().optional(),
    limit: z.number().optional(),
  }),
  outputSchema: z.object({
    contacts: z.array(z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
    })),
  }),
  execute: async ({ search, limit }) => {
    const contacts = await db.Contact.query()
      .where(search ? `name LIKE '%${search}%'` : '1=1')
      .limit(limit || 10)
      .all()
    return { contacts }
  },
})

export const createContact = createTool({
  id: 'create-contact',
  description: 'Create a new CRM contact',
  inputSchema: z.object({
    name: z.string(),
    email: z.string().email(),
    phone: z.string().optional(),
  }),
  execute: async (input) => {
    const contact = await db.Contact.create(input)
    return { contact }
  },
})
```

Convert all 80+ action handlers the same way. Organize by domain:
- `src/mastra/tools/contact-tools.ts`
- `src/mastra/tools/deal-tools.ts`
- `src/mastra/tools/project-tools.ts`
- `src/mastra/tools/ticket-tools.ts`
- `src/mastra/tools/invoice-tools.ts`
- `src/mastra/tools/whatsapp-tools.ts`
- `src/mastra/tools/workspace-tools.ts`
- `src/mastra/tools/workflow-tools.ts`
- `src/mastra/tools/ai-tools.ts`

## Step 5: Create the Oryn Agent
**File: `src/mastra/agents/oryn-agent.ts`**
```typescript
import { Agent } from '@mastra/core/agent'
import { Memory } from '@mastra/memory'
import { listContacts, createContact } from '../tools/contact-tools'
// Import all other tools...

export const orynAgent = new Agent({
  id: 'oryn-assistant',
  name: 'Oryn AI Assistant',
  instructions: `
You are Oryn, an AI CRM assistant. You help users manage:
- CRM (contacts, deals, pipeline)
- Projects & tasks
- Tickets & support
- Invoices & payments
- Inventory & products
- Staff & employees
- WhatsApp messaging
- Workspace settings & automation

Use the available tools to perform actions. Always confirm before destructive operations.
  `,
  model: process.env.AI_MODEL || 'openai/gpt-4o',
  tools: {
    listContacts,
    createContact,
    // ... all other tools
  },
  memory: new Memory({
    options: {
      lastMessages: 50,
      observationalMemory: true,
    },
  }),
})
```

## Step 6: Wire Chat Route with Mastra
**Replace `src/app/api/ai/chat/route.ts` (or create if needed):**
```typescript
import { handleChatStream } from '@mastra/ai-sdk'
import { createUIMessageStreamResponse } from 'ai'
import { mastra } from '@/mastra'

export async function POST(req: Request) {
  const params = await req.json()
  const stream = await handleChatStream({
    mastra,
    agentId: 'oryn-assistant',
    params,
  })
  return createUIMessageStreamResponse({ stream })
}

export async function GET() {
  const memory = await mastra.getAgentById('oryn-assistant').getMemory()
  let response = null
  try {
    response = await memory?.recall({
      threadId: 'default',
      resourceId: 'default',
    })
  } catch {}
  return Response.json(response?.messages || [])
}
```

## Step 7: Handle Dynamic Model Selection
The old system had provider/model selection in `lib/ai/providers.ts`. Mastra handles this natively via model router strings (`"openai/gpt-4o"`, `"anthropic/claude-sonnet-4-6"`).

For user-selectable models, use dynamic model selection:
```typescript
const agent = new Agent({
  id: 'oryn-assistant',
  model: ({ requestContext }) => {
    const provider = requestContext.get('provider') || 'openai'
    const model = requestContext.get('model') || 'gpt-4o'
    return `${provider}/${model}`
  },
  // ...
})
```

Pass `requestContext` from the chat route:
```typescript
const stream = await handleChatStream({
  mastra,
  agentId: 'oryn-assistant',
  params: {
    ...params,
    requestContext: new Map([
      ['provider', params.provider || 'openai'],
      ['model', params.model || 'gpt-4o'],
    ]),
  },
})
```

## Step 8: Convert Plugins to Skills
Skills should be in `src/mastra/skills/` following the [agentskills.io](https://agentskills.io) spec.

**Example — Slack skill:**
**File: `src/mastra/skills/slack/SKILL.md`**
```markdown
---
name: slack
description: Send messages, notifications, and alerts to Slack channels
version: 1.0.0
tags:
  - communication
  - notifications
---

# Slack Integration

You can send messages to Slack channels using the `send_slack_message` tool.

## Usage
- Send notifications about new tickets, deals, or invoices
- Alert team members about important updates
- Use appropriate channels for different types of messages
```

Each skill's tools go alongside its `SKILL.md`:
```
src/mastra/skills/
  slack/
    SKILL.md
    references/
      api-docs.md
  shopify/
    SKILL.md
    references/
      webhooks.md
  stripe/
    SKILL.md
  crm/
    SKILL.md          # Domain skill for CRM operations
  projects/
    SKILL.md          # Domain skill for project management
  whatsapp/
    SKILL.md          # Domain skill for WhatsApp messaging
```

For the marketplace, the UI should list skills instead of (or in addition to) plugins:
- `src/app/admin/marketplace/page.tsx` — Update to show skills for install
- Skills can be installed by copying them to `src/mastra/skills/` directory or via a DB-based configuration

## Step 9: Plugin System Preservation
Keep `plugins/` directory and `src/lib/plugin-sdk/`, `src/lib/plugin-system/` for:
- Webhook receivers that run outside agent context (Slack events, webhook calls)
- Background automation triggers (incoming email, scheduled jobs)
- MCP server integration (already working)
- Actions that need to run without agent involvement

Plugins and skills coexist — plugins handle background/hook events, skills handle agent-accessible knowledge.

## Step 10: Frontend Chat Integration
The chat UI uses `useChat()` from `@ai-sdk/react`. The current components should keep working since `handleChatStream()` returns AI SDK-compatible streams.

**Client component (already exists as `FloatingAssistant`):**
```tsx
'use client'
import { useChat } from '@ai-sdk/react'

export function ChatPanel() {
  const { messages, input, handleInputChange, handleSubmit } = useChat({
    api: '/api/ai/chat',
  })
  return (
    <div>
      {messages.map(m => <div key={m.id}>{m.content}</div>)}
      <form onSubmit={handleSubmit}>
        <input value={input} onChange={handleInputChange} />
      </form>
    </div>
  )
}
```

## Step 11: Remove Obsolete Files
After migration, delete:
- `src/lib/ai/` (replaced by `src/mastra/`)

## Step 12: Environment Variables
Copy `.env.local` from the old project or create:
```
DATABASE_URL=postgresql://localhost:5432/oryn
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-...
GOOGLE_API_KEY=...
# Mastra providers use standard env var names
NEXTAUTH_SECRET=...
NEXTAUTH_URL=http://localhost:3000
```

## Mastra Provider Model Names (common ones)
| Provider | Format | Env Var |
|---|---|---|
| OpenAI | `openai/gpt-4o` | `OPENAI_API_KEY` |
| Anthropic | `anthropic/claude-sonnet-4-6` | `ANTHROPIC_API_KEY` |
| Google | `google/gemini-2.5-flash` | `GOOGLE_API_KEY` |
| Grok | `xai/grok-4.3` | `XAI_API_KEY` |
| DeepSeek | `deepseek/deepseek-chat` | `DEEPSEEK_API_KEY` |
| OpenRouter | `openrouter/provider/model` | `OPENROUTER_API_KEY` |

## Testing the Migration
```bash
npm run dev
# Visit http://localhost:3000
# Open chat panel and ask "List my contacts" — should use Mastra agent
```

## Troubleshooting
- **Module not found: @mastra/xxx** — Run `npm install @mastra/xxx@latest`
- **Model not responding** — Check env var for provider
- **Tool not executing** — Ensure tool is registered in agent's `tools` object and uses `createTool()`
- **Stream not working** — Check `handleChatStream()` usage in the route
- **Memory not persisting** — Verify storage is configured in Mastra instance

## References
- Mastra docs index: https://mastra.ai/llms.txt
- Mastra agents: https://mastra.ai/docs/agents/overview.md
- Mastra tools: https://mastra.ai/docs/agents/using-tools.md
- Mastra Next.js guide: https://mastra.ai/guides/getting-started/next-js.md
- Mastra memory: https://mastra.ai/docs/memory/overview.md
- Mastra skills: https://mastra.ai/docs/agents/skills.md
- Mastra workflows: https://mastra.ai/docs/workflows/overview.md
- Agent skills spec: https://agentskills.io
