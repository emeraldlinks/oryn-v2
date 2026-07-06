import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const sendWhatsApp = createTool({
  id: 'send-whatsapp',
  description: 'Send a WhatsApp message via Meta Cloud API',
  inputSchema: z.object({
    to: z.string().describe('Recipient phone with country code (e.g. 15551234567)'),
    body: z.string().describe('Message text'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('send_whatsapp', context, {} as any)
  },
})

export const checkWhatsAppConfig = createTool({
  id: 'check-whatsapp-config',
  description: 'Check if WhatsApp is configured for the workspace',
  inputSchema: z.object({}),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('check_whatsapp_config', context, {} as any)
  },
})
