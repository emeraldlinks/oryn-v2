import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { executeAction } from '@/lib/ai/actions'

export const listProjects = createTool({
  id: 'list-projects',
  description: 'List all projects with optional filters',
  inputSchema: z.object({
    status: z.string().optional().describe('Filter by status (active, on_hold, completed, cancelled)'),
    search: z.string().optional().describe('Search by name'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_projects', context, {} as any)
  },
})

export const createProject = createTool({
  id: 'create-project',
  description: 'Create a new project',
  inputSchema: z.object({
    name: z.string().describe('Project name'),
    description: z.string().optional(),
    status: z.string().optional(),
    priority: z.string().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    ownerId: z.number().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('create_project', context, {} as any)
  },
})

export const getProject = createTool({
  id: 'get-project',
  description: 'Get a single project by ID with all tasks and milestones',
  inputSchema: z.object({
    id: z.number().describe('Project ID'),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('get_project', context, {} as any)
  },
})

export const updateProject = createTool({
  id: 'update-project',
  description: 'Update an existing project',
  inputSchema: z.object({
    id: z.number().describe('Project ID'),
    name: z.string().optional(),
    status: z.string().optional(),
    priority: z.string().optional(),
    description: z.string().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('update_project', context, {} as any)
  },
})

export const listProjectTasks = createTool({
  id: 'list-project-tasks',
  description: 'List tasks within a project',
  inputSchema: z.object({
    projectId: z.number().optional(),
    status: z.string().optional(),
    assigneeId: z.number().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('list_project_tasks', context, {} as any)
  },
})

export const createProjectTask = createTool({
  id: 'create-project-task',
  description: 'Create a new task within a project',
  inputSchema: z.object({
    projectId: z.number().describe('Project ID'),
    title: z.string().describe('Task title'),
    description: z.string().optional(),
    status: z.string().optional(),
    priority: z.string().optional(),
    assigneeId: z.number().optional(),
    dueDate: z.string().optional(),
    estimatedHours: z.number().optional(),
  }),
  execute: async ({ context }: { context: Record<string, unknown> }) => {
    return executeAction('create_project_task', context, {} as any)
  },
})
