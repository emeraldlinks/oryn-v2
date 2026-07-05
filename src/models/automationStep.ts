import type { AutomationRun } from "./automationRun";

export interface AutomationStep {
  id?: number;
  // @index;not null
  runId: number;
  // @default:0
  stepOrder: number;
  // @length:50;not null;enum:(trigger,filter,action,delay)
  stepType: string;
  // @length:200;nullable
  stepLabel?: string;
  // @length:100;nullable
  actionType?: string;
  // @nullable
  pluginId?: number;
  // @json;nullable
  config?: Record<string, unknown>;
  // @json;nullable
  input?: Record<string, unknown>;
  // @json;nullable
  output?: Record<string, unknown>;
  // @json;nullable
  error?: { message: string; code?: string; retryable?: boolean };
  // @length:20;not null;enum:(pending,running,success,failed,skipped)
  status: string;
  // @default:0
  duration: number;
  // @nullable
  startedAt?: string;
  // @nullable
  completedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  
  // @relation manytoone:AutomationRun;foreignKey:runId;onDelete:CASCADE
  run?: AutomationRun;
}
