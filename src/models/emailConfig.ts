import type { Workspace } from "./workspace";

export interface EmailConfig {

 // @auto;primaryKey
  id?: number;
 // @index;not null
  workspaceId: number;
 // @length:100;not null
  smtpHost: string;
 // @not null
  smtpPort: number;
 // @length:100;nullable
  smtpUser?: string;
 // @nullable
  smtpPass?: string;
 // @length:100;nullable
  fromName?: string;
 // @length:100;nullable
  fromEmail?: string;
 // @default:false
  useEnvFallback: boolean;
 // @nullable;length:100
  imapHost?: string;
 // @nullable
  imapPort?: number;
 // @nullable;default:false
  imapSecure?: boolean;
 // @nullable;length:100
  imapUser?: string;
 // @nullable
  imapPass?: string;
  createdAt?: string;
  updatedAt?: string;

 // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;

}
