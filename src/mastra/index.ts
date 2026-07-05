import { Mastra } from '@mastra/core'
import { Memory } from '@mastra/memory'
import { orynAgent } from './agents/oryn-agent'

// TODO: Replace with @mastra/postgres when PostgreSQL is available
// import { PostgresStore } from '@mastra/postgres'
// const storage = new PostgresStore({ connectionString: process.env.DATABASE_URL })

const storage: any = undefined

export const mastra = new Mastra({
  agents: { orynAgent },
  storage: storage as any,
})
