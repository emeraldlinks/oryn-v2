import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const listInvoices = createTool({
  id: 'list-invoices',
  description: 'List invoices with optional filters',
  inputSchema: z.object({
    status: z.string().optional().describe('Filter by status (draft, sent, paid, overdue, cancelled)'),
    contactId: z.number().optional().describe('Filter by contact'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_invoices', context, {} as any)
  },
})

export const getInvoice = createTool({
  id: 'get-invoice',
  description: 'Get a single invoice by ID',
  inputSchema: z.object({
    id: z.number().describe('Invoice ID'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('get_invoice', context, {} as any)
  },
})

export const createInvoice = createTool({
  id: 'create-invoice',
  description: 'Create a new invoice',
  inputSchema: z.object({
    contactId: z.number().describe('Contact/client ID'),
    items: z.any().describe('Array of invoice items with description, quantity, unitPrice'),
    dueDate: z.string().optional().describe('Due date (YYYY-MM-DD)'),
    notes: z.string().optional(),
    status: z.string().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('create_invoice', context, {} as any)
  },
})
