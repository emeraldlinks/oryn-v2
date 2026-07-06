import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const sendEmail = createTool({
  id: 'send-email',
  description: 'Send an email using workspace SMTP configuration',
  inputSchema: z.object({
    to: z.string().describe('Recipient email address'),
    subject: z.string().describe('Email subject'),
    body: z.string().describe('Email body (HTML supported)'),
    cc: z.string().optional().describe('CC recipients (comma-separated)'),
    bcc: z.string().optional().describe('BCC recipients (comma-separated)'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('send_email', context, {} as any)
  },
})

export const generateDocument = createTool({
  id: 'generate-document',
  description: 'Generate a document (PDF, CSV, XLSX, HTML)',
  inputSchema: z.object({
    format: z.string().optional().describe('Format: pdf, csv, xlsx, html'),
    title: z.string().optional().describe('Document title'),
    content: z.any().optional().describe('Content object with title, summary, sections'),
    filename: z.string().optional().describe('Output filename without extension'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('generate_document', context, {} as any)
  },
})
