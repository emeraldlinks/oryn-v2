import type { Plugin } from "./plugin";

export interface PluginAuth {
  id?: number;
  // @index;not null
  pluginId: number;
  // @length:50;not null;enum:(oauth2,apikey,basic_auth,digest_auth,bearer_token,custom)
  authType: string;
  // @length:200;not null
  label: string;
  // @length:500;nullable
  description?: string;
  // @json;nullable
  config?: {
    authorizationUrl?: string;
    tokenUrl?: string;
    refreshUrl?: string;
    scopes?: { name: string; description: string }[];
    clientIdLabel?: string;
    extraParams?: Record<string, string>;
    customAuthHandler?: string;
  };
  // @json;nullable
  fields?: { key: string; label: string; type: string; required: boolean; placeholder?: string; secret?: boolean }[];
  // @default:true
  active: boolean;
  createdAt?: string;
  updatedAt?: string;

  // @relation manytoone:Plugin;foreignKey:pluginId;onDelete:CASCADE
  plugin?: Plugin;
}
