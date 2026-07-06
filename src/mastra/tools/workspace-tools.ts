import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const getWorkspaceStats = createTool({
  id: 'get-workspace-stats',
  description: 'Get aggregated statistics across all workspace entities',
  inputSchema: z.object({}),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('get_workspace_stats', context, {} as any)
  },
})

export const getDashboardSummary = createTool({
  id: 'get-dashboard-summary',
  description: 'Get comprehensive dashboard summary with stats and recent activity',
  inputSchema: z.object({}),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('get_dashboard_summary', context, {} as any)
  },
})

export const searchEverything = createTool({
  id: 'search-everything',
  description: 'Search across all entities in the workspace',
  inputSchema: z.object({
    query: z.string().describe('Search query'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('search_everything', context, {} as any)
  },
})

export const searchWeb = createTool({
  id: 'search-web',
  description: 'Search the internet for information',
  inputSchema: z.object({
    query: z.string().describe('Web search query'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('search_web', context, {} as any)
  },
})

export const browseUrl = createTool({
  id: 'browse-url',
  description: 'Open and read the content of a specific web page',
  inputSchema: z.object({
    url: z.string().describe('Full URL to browse'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('browse_url', context, {} as any)
  },
})

export const extractFromImage = createTool({
  id: 'extract-from-image',
  description: 'Extract text and data from an image',
  inputSchema: z.object({
    imageUrl: z.string().describe('Data URL or public URL of the image'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('extract_from_image', context, {} as any)
  },
})
