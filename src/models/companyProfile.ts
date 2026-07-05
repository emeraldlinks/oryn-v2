import type { Workspace } from "./workspace";

export interface CompanyProfile {

 // @auto;primaryKey
  id?: number;
 // @index;not null
  workspaceId: number;
 // @length:200;nullable
  companyName?: string;
 // @length:500;nullable
  logoUrl?: string;
 // @length:20;nullable
  logoBase64?: string;
 // @length:100;nullable
  tagline?: string;
 // @nullable;length:500
  address?: string;
 // @nullable;length:100
  phone?: string;
 // @nullable;length:100
  email?: string;
 // @nullable;length:200
  website?: string;
 // @nullable;length:50
  brandColor?: string;
 // @nullable;length:100
  letterheadTitle?: string;
 // @nullable
  letterheadSubtitle?: string;
 // @nullable
  letterheadFooter?: string;
 // @nullable
  letterheadLogoAlign?: string;
 // @json;nullable
  socialLinks?: Record<string, string>;
  createdAt?: string;
  updatedAt?: string;

 // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;

}
