import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const listTickets = createTool({
  id: 'list-tickets',
  description: 'List support tickets with optional filters',
  inputSchema: z.object({
    status: z.string().optional().describe('Filter by status (open, in_progress, resolved, closed)'),
    priority: z.string().optional().describe('Filter by priority (low, medium, high, urgent)'),
    assignedTo: z.number().optional().describe('Filter by assignee'),
    contactId: z.number().optional().describe('Filter by contact'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_tickets', context, {} as any)
  },
})

export const createTicket = createTool({
  id: 'create-ticket',
  description: 'Create a new support ticket',
  inputSchema: z.object({
    subject: z.string().describe('Ticket subject'),
    description: z.string().optional().describe('Detailed description'),
    status: z.string().optional().describe('Status'),
    priority: z.string().optional().describe('Priority'),
    contactId: z.number().optional().describe('Contact ID'),
    assignedTo: z.number().optional().describe('Assignee user ID'),
    source: z.string().optional().describe('Source channel'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('create_ticket', context, {} as any)
  },
})

export const updateTicket = createTool({
  id: 'update-ticket',
  description: 'Update a support ticket',
  inputSchema: z.object({
    id: z.number().describe('Ticket ID'),
    status: z.string().optional(),
    priority: z.string().optional(),
    assignedTo: z.number().optional(),
    subject: z.string().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('update_ticket', context, {} as any)
  },
})

export const getTicket = createTool({
  id: 'get-ticket',
  description: 'Get a single ticket by ID with messages',
  inputSchema: z.object({
    id: z.number().describe('Ticket ID'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('get_ticket', context, {} as any)
  },
})

export const addTicketMessage = createTool({
  id: 'add-ticket-message',
  description: 'Add a message to a support ticket',
  inputSchema: z.object({
    ticketId: z.number().describe('Ticket ID'),
    content: z.string().describe('Message content'),
    isInternal: z.boolean().optional().describe('Internal note (not visible to client)'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('add_ticket_message', context, {} as any)
  },
})
