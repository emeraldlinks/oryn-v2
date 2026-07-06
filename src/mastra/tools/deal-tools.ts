import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const listDeals = createTool({
  id: 'list-deals',
  description: 'Search and list deals with optional filters',
  inputSchema: z.object({
    stage: z.string().optional().describe('Filter by stage (lead, qualified, proposal, negotiation, closed_won, closed_lost)'),
    assignedTo: z.number().optional().describe('Filter by assignee user ID'),
    search: z.string().optional().describe('Search by title'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_deals', context, {} as any)
  },
})

export const createDeal = createTool({
  id: 'create-deal',
  description: 'Create a new deal in the CRM pipeline',
  inputSchema: z.object({
    contactId: z.number().describe('Contact ID'),
    title: z.string().describe('Deal title'),
    value: z.number().optional().describe('Deal value/amount'),
    currency: z.string().optional().describe('Currency code (USD, EUR, etc.)'),
    stage: z.string().optional().describe('Pipeline stage'),
    probability: z.number().optional().describe('Win probability (0-100)'),
    expectedCloseDate: z.string().optional().describe('Expected close date (YYYY-MM-DD)'),
    assignedTo: z.number().optional().describe('Assignee user ID'),
    branchId: z.number().optional().describe('Branch ID'),
    notes: z.string().optional().describe('Notes'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('create_deal', context, {} as any)
  },
})

export const getDeal = createTool({
  id: 'get-deal',
  description: 'Get a single deal by ID',
  inputSchema: z.object({
    id: z.number().describe('Deal ID'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('get_deal', context, {} as any)
  },
})

export const updateDeal = createTool({
  id: 'update-deal',
  description: 'Update an existing deal',
  inputSchema: z.object({
    id: z.number().describe('Deal ID'),
    title: z.string().optional(),
    value: z.number().optional(),
    stage: z.string().optional(),
    probability: z.number().optional(),
    expectedCloseDate: z.string().optional(),
    assignedTo: z.number().optional(),
    notes: z.string().optional(),
    lostReason: z.string().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('update_deal', context, {} as any)
  },
})

export const countDeals = createTool({
  id: 'count-deals',
  description: 'Get total number of deals, optionally by stage',
  inputSchema: z.object({
    stage: z.string().optional().describe('Filter by stage'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('count_deals', context, {} as any)
  },
})
