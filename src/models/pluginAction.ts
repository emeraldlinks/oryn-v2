import type { Plugin } from "./plugin";
import type { Workspace } from "./workspace";

export interface PluginAction {
  id?: number;
  //@index;not null
  pluginId: number;
  //@index;not null
  workspaceId: number;
  //@length:100;not null
  actionType: string;
  //@length:200;not null
  displayName: string;
  //@length:500;nullable
  description?: string;
  //@json;nullable
  paramSchema?: Record<string, unknown>;
  //@default:true
  active: boolean;
  createdAt?: string;
  updatedAt?: string;

  //@relation manytoone:Plugin;foreignKey:pluginId;onDelete:CASCADE
  plugin?: Plugin;
  //@relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
}
