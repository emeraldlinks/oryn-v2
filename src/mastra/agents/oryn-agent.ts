import { Agent } from '@mastra/core/agent'
import { Memory } from '@mastra/memory'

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
  tools: {},
  memory: new Memory({
    options: {
      lastMessages: 50,
      observationalMemory: true,
    },
  }),
})
