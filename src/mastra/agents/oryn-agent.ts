import { Agent } from '@mastra/core/agent'
import { Memory } from '@mastra/memory'
import {
  listContacts, createContact, getContact, updateContact, countContacts,
} from '../tools/contact-tools'
import {
  listDeals, createDeal, getDeal, updateDeal, countDeals,
} from '../tools/deal-tools'
import {
  listTickets, createTicket, updateTicket, getTicket, addTicketMessage,
} from '../tools/ticket-tools'
import {
  listProjects, createProject, getProject, updateProject,
  listProjectTasks, createProjectTask,
} from '../tools/project-tools'
import {
  listInvoices, getInvoice, createInvoice,
} from '../tools/invoice-tools'
import {
  sendWhatsApp, checkWhatsAppConfig,
} from '../tools/whatsapp-tools'
import {
  getWorkspaceStats, getDashboardSummary, searchEverything,
  searchWeb, browseUrl, extractFromImage,
} from '../tools/workspace-tools'
import {
  listJobs, createJob, listApplications, scanCV,
} from '../tools/hiring-tools'
import {
  sendEmail, generateDocument,
} from '../tools/email-tools'
import {
  listPlugins, installPlugin, runPluginAction,
} from '../tools/plugin-tools'

export const orynAgent = new Agent({
  id: 'oryn-assistant',
  name: 'Oryn AI Assistant',
  instructions: `
You are Oryn, an AI CRM assistant. You help users manage:
- CRM (contacts, deals, pipeline)
- Projects & tasks
- Tickets & support
- Invoices & payments
- Inventory & products
- Staff & employees
- Hiring & recruitment
- WhatsApp messaging
- Email communications
- Document generation
- Web search & browsing
- Plugin management
- Workspace settings & automation

Use the available tools to perform actions. Always confirm before destructive operations.
  `,
  model: {
    provider: 'OPEN_AI',
    name: process.env.AI_MODEL || 'gpt-4o',
  },
  tools: {
    listContacts, createContact, getContact, updateContact, countContacts,
    listDeals, createDeal, getDeal, updateDeal, countDeals,
    listTickets, createTicket, updateTicket, getTicket, addTicketMessage,
    listProjects, createProject, getProject, updateProject,
    listProjectTasks, createProjectTask,
    listInvoices, getInvoice, createInvoice,
    sendWhatsApp, checkWhatsAppConfig,
    getWorkspaceStats, getDashboardSummary, searchEverything,
    searchWeb, browseUrl, extractFromImage,
    listJobs, createJob, listApplications, scanCV,
    sendEmail, generateDocument,
    listPlugins, installPlugin, runPluginAction,
  },
  memory: new Memory({
    options: {
      lastMessages: 50,
      observationalMemory: true,
    },
  }),
})
