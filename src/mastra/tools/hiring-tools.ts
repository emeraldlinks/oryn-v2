import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const listJobs = createTool({
  id: 'list-jobs',
  description: 'List job postings',
  inputSchema: z.object({
    status: z.string().optional().describe('Filter by status (draft, open, closed)'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_jobs', context, {} as any)
  },
})

export const createJob = createTool({
  id: 'create-job',
  description: 'Create a new job posting',
  inputSchema: z.object({
    title: z.string().describe('Job title'),
    department: z.string().optional(),
    location: z.string().optional(),
    type: z.string().optional(),
    description: z.string().optional(),
    requirements: z.string().optional(),
    salaryMin: z.number().optional(),
    salaryMax: z.number().optional(),
    currency: z.string().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('create_job', context, {} as any)
  },
})

export const listApplications = createTool({
  id: 'list-applications',
  description: 'List job applications',
  inputSchema: z.object({
    jobId: z.number().optional(),
    status: z.string().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_applications', context, {} as any)
  },
})

export const scanCV = createTool({
  id: 'scan-cv',
  description: 'Scan a candidate CV and extract structured data with AI scoring',
  inputSchema: z.object({
    text: z.string().describe('CV text content to scan'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('scan_cv', context, {} as any)
  },
})
