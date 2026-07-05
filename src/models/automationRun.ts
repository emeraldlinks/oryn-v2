import type { Workspace } from "./workspace";
import type { Workflow } from "./workflow";
import type { Plugin } from "./plugin";
import type { PluginConnection } from "./pluginConnection";

export interface AutomationRun {
  id?: number;
  // @index;not null
  workspaceId: number;
  // @index;not null;nullable
  workflowId?: number;
  // @length:50;not null;enum:(trigger,action,webhook,scheduled)
  runType: string;
  // @length:200;nullable
  triggerType?: string;
  // @length:200;nullable
  actionType?: string;
  // @nullable
  pluginId?: number;
  // @nullable
  connectionId?: number;
  // @json;nullable
  input?: Record<string, unknown>;
  // @json;nullable
  output?: Record<string, unknown>;
  // @json;nullable
  error?: { message: string; code?: string; stack?: string; retryable?: boolean };
  // @length:20;not null;enum:(pending,running,success,failed,skipped,retrying)
  status: string;
  // @default:0
  attemptCount: number;
  // @default:0
  maxAttempts: number;
  // @nullable
  startedAt?: string;
  // @nullable
  completedAt?: string;
  // @nullable
  nextRetryAt?: string;
  // @default:false
  isTest: boolean;
  // @json;nullable
  metadata?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;

  // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
  // @relation manytoone:Workflow;foreignKey:workflowId;onDelete:SET_NULL
  workflow?: Workflow;
  // @relation manytoone:Plugin;foreignKey:pluginId;onDelete:SET_NULL
  plugin?: Plugin;
  // @relation manytoone:PluginConnection;foreignKey:connectionId;onDelete:SET_NULL
  connection?: PluginConnection;
}
