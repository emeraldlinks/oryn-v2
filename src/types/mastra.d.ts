declare module '@mastra/core' {
  import { Agent } from '@mastra/core/agent'
  export class Mastra {
    constructor(config: { agents: Record<string, Agent>; storage?: any })
    getAgent(id: string): Agent
  }
}

declare module '@mastra/core/agent' {
  import { Memory } from '@mastra/memory'
  export class Agent {
    constructor(config: {
      id: string
      name?: string
      instructions?: string
      model?: any
      tools?: Record<string, any>
      memory?: Memory
    })
    getMemory(): Memory | undefined
  }
}

declare module '@mastra/core/tools' {
  import { z } from 'zod'
  export function createTool<TSchema extends z.ZodTypeAny, TOut = unknown>(config: {
    id: string
    description: string
    inputSchema: TSchema
    outputSchema?: z.ZodType<TOut>
    execute: (opts: { context: z.infer<TSchema> }) => Promise<TOut>
  }): any
}

declare module '@mastra/memory' {
  export class Memory {
    constructor(config?: { options?: { lastMessages?: number; observationalMemory?: boolean } })
    remember?(threadId: string, resourceId: string, messages: any[]): Promise<void>
    recall?(opts: { threadId: string; resourceId: string }): Promise<{ messages: any[] } | null>
  }
}
