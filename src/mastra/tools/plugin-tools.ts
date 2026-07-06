import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const listPlugins = createTool({
  id: 'list-plugins',
  description: 'List all installed plugins in the workspace with their status',
  inputSchema: z.object({}),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_plugins', context, {} as any)
  },
})

export const installPlugin = createTool({
  id: 'install-plugin',
  description: 'Install a new plugin from the marketplace by name',
  inputSchema: z.object({
    name: z.string().describe('Plugin name (e.g. slack, github, stripe)'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('install_plugin', context, {} as any)
  },
})

export const runPluginAction = createTool({
  id: 'run-plugin-action',
  description: 'Execute a specific plugin action',
  inputSchema: z.object({
    pluginName: z.string().describe('Plugin name (e.g. slack, telegram)'),
    actionName: z.string().describe('Action name (e.g. send_message, create_issue)'),
    params: z.string().optional().describe('JSON object of parameters'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('run_plugin_action', context, {} as any)
  },
})
