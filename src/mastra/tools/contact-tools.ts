import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const listContacts = createTool({
  id: 'list-contacts',
  description: 'Search and list CRM contacts with optional filters',
  inputSchema: z.object({
    search: z.string().optional().describe('Search by name, email, or company'),
    status: z.string().optional().describe('Filter by status'),
    assignedTo: z.number().optional().describe('Filter by assignee user ID'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_contacts', context, {} as any)
  },
})

export const createContact = createTool({
  id: 'create-contact',
  description: 'Create a new CRM contact',
  inputSchema: z.object({
    firstName: z.string().describe('First name'),
    lastName: z.string().describe('Last name'),
    email: z.string().email().optional().describe('Email address'),
    phone: z.string().optional().describe('Phone number'),
    company: z.string().optional().describe('Company name'),
    title: z.string().optional().describe('Job title'),
    source: z.string().optional().describe('Source (e.g. direct, referral, website)'),
    status: z.string().optional().describe('Status (lead, active, inactive)'),
    assignedTo: z.number().optional().describe('Assignee user ID'),
    tags: z.any().optional().describe('Tags array or comma-separated string'),
    customFields: z.any().optional().describe('Custom field values'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('create_contact', context, {} as any)
  },
})

export const getContact = createTool({
  id: 'get-contact',
  description: 'Get a single contact by ID',
  inputSchema: z.object({
    id: z.number().describe('Contact ID'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('get_contact', context, {} as any)
  },
})

export const updateContact = createTool({
  id: 'update-contact',
  description: 'Update an existing contact',
  inputSchema: z.object({
    id: z.number().describe('Contact ID'),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    company: z.string().optional(),
    title: z.string().optional(),
    status: z.string().optional(),
    assignedTo: z.number().optional(),
    tags: z.any().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('update_contact', context, {} as any)
  },
})

export const countContacts = createTool({
  id: 'count-contacts',
  description: 'Get total number of contacts, optionally by status',
  inputSchema: z.object({
    status: z.string().optional().describe('Filter by status'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('count_contacts', context, {} as any)
  },
})
