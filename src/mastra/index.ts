import { Mastra } from '@mastra/core'
import { Memory } from '@mastra/memory'
import { orynAgent } from './agents/oryn-agent'

export const mastra = new Mastra({
  agents: { orynAgent },
})
