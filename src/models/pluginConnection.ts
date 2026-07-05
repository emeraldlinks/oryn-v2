import type { Plugin } from "./plugin";
import type { Workspace } from "./workspace";

export interface PluginConnection {
  id?: number;
  //@index;not null
  workspaceId: number;
  //@index;not null
  pluginId: number;
  //@length:200;not null
  name: string;
  //@length:50;not null;enum:(oauth2,apikey,basic_auth,digest_auth,bearer_token,custom)
  authType: string;
  //@json;nullable
  credentials?: Record<string, unknown>;
  //@nullable
  accessToken?: string;
  //@nullable
  refreshToken?: string;
  //@nullable
  tokenExpiresAt?: string;
  //@nullable
  scopes?: string;
  //@length:500;nullable
  apiBaseUrl?: string;
  //@json;nullable
  metadata?: Record<string, unknown>;
  //@default:true
  active: boolean;
  //@nullable
  lastTestedAt?: string;
  //@nullable
  lastTestResult?: string;
  //@nullable
  lastHealthCheckAt?: string;
  //@length:50;nullable;enum:(unknown,healthy,degraded,unhealthy)
  healthStatus?: string;
  createdAt?: string;
  updatedAt?: string;

  //@relation manytoone:Plugin;foreignKey:pluginId;onDelete:CASCADE
  plugin?: Plugin;
  //@relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
}
