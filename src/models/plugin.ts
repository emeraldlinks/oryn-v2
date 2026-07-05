import type { Workspace } from "./workspace";

export interface Plugin {
  id?: number;
  // @index;not null
  workspaceId: number;
  // @length:100;not null;unique
  name: string;
  // @length:200;not null
  displayName: string;
  // @length:2048;nullable
  description?: string;
  // @length:50;not null
  version: string;
  // @length:300;nullable
  author?: string;
  // @length:500;nullable
  repositoryUrl?: string;
  // @length:500;nullable
  iconUrl?: string;
  // @json;nullable
  categories?: string[];
  // @json;nullable
  permissions?: string[];
  // @json;nullable
  config?: Record<string, unknown>;
  // @json;nullable
  configSchema?: Record<string, unknown>;
  // @json;nullable
  dependencies?: string[];
  // @default:inactive;enum:(active,inactive,error)
  status: string;
  // @nullable
  lastError?: string;
  // @default:0
  installCount: number;
  // @default:0
  runCount: number;
  // @default:false
  isInternal: boolean;
  // @nullable
  lastRunAt?: string;
  createdAt?: string;
  updatedAt?: string;

  // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
}
