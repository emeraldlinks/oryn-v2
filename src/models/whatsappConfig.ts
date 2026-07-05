import type { Workspace } from "./workspace";

export interface WhatsAppConfig {
  id?: number;
  // @index;not null
  workspaceId: number;
  // @length:500;not null
  phoneNumberId: string;
  // @length:500;not null
  accessToken: string;
  // @length:20;not null
  businessPhoneNumber: string;
  // @length:100;nullable
  verifyToken?: string;
  // @length:500;nullable
  webhookSecret?: string;
  // @default:true
  active: boolean;
  // @nullable
  webhookVerifiedAt?: string;
  createdAt?: string;
  updatedAt?: string;

  // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
}
