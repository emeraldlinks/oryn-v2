import type { Workspace } from "./workspace";

export interface Workflow {
  id?: number;
  // @index;not null
  workspaceId: number;
  // @length:200;not null
  name: string;
  // @length:500;nullable
  description?: string;
  // @index;nullable
  pluginId?: number;
  // @length:100;not null
  triggerType: string;
  // @json;not null
  triggerConfig: {
    event?: string;
    pollInterval?: number;
    webhookId?: number;
    schedule?: string;
    connectionId?: number;
    filters?: { field: string; operator: string; value: unknown }[];
  };
 // @json;not null
  steps: {
    id: string;
    type: "trigger" | "filter" | "action" | "delay" | "router";
    label: string;
    pluginId?: number;
    connectionId?: number;
    actionType?: string;
    params?: Record<string, unknown>;
    filters?: { field: string; operator: string; value: unknown }[];
    delayMinutes?: number;
    continueOnError?: boolean;
  }[];
  // @json;nullable
  errorConfig?: {
    retryOnFailure: boolean;
    maxRetries: number;
    retryDelayMs: number;
    notifyOnFailure: boolean;
    notificationEmail?: string;
    fallbackAction?: string;
  };
  //@default:true
  active: boolean;
  //@default:0
  runCount: number;
  // @default:0
  failureCount: number;
  // @nullable
  lastRunAt?: string;
  // @nullable
  lastError?: string;
  // @default:false
  isTemplate: boolean;
  // @length:50;nullable
  status?: string;
  createdAt?: string;
  updatedAt?: string;

  // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
}
