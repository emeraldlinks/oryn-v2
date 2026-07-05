import type { Plugin } from "./plugin";
import type { Workspace } from "./workspace";

export interface PluginWebhook {
  id?: number;
  // @index;not null
  workspaceId: number;
  // @index;not null
  pluginId: number;
  // @length:100;not null
  triggerType: string;
  // @length:500;not null
  webhookUrl: string;
  // @length:50;not null;enum:(active,paused,error)
  status: string;
  // @json;nullable
  headers?: Record<string, string>;
  // @json;nullable
  config?: Record<string, unknown>;
  // @nullable
  lastDeliveryAt?: string;
  // @default:0
  deliveryCount: number;
  // @default:0
  failureCount: number;
  // @nullable
  lastError?: string;
  // @length:100;nullable
  verificationToken?: string;
  // @default:false
  verified: boolean;
  createdAt?: string;
  updatedAt?: string;

  // @relation manytoone:Plugin;foreignKey:pluginId;onDelete:CASCADE
  plugin?: Plugin;
  // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
}
