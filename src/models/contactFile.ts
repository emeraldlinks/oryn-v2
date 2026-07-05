import type { Contact } from "./contact";
import type { User } from "./user";
import type { Workspace } from "./workspace";

export interface ContactFile {

 // @auto;primaryKey
  id?: number;
 // @index;not null
  workspaceId: number;
 // @index;not null
  contactId: number;
 // @length:255;not null
  fileName: string;
 // @length:50;not null
  fileType: string;
 // @nullable
  fileSize?: number;
 // @length:500;not null
  fileUrl: string;
 // @default:org;enum:(org,client)
  uploadedBy: string;
 // @nullable
  uploadedById?: number;
 // @nullable;length:500
  description?: string;
 // @default:false
  isSharedWithClient: boolean;
  createdAt?: string;
  updatedAt?: string;

 // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
 // @relation manytoone:Contact;foreignKey:contactId
  contact?: Contact;
 // @relation manytoone:User;foreignKey:uploadedById
  uploadedByUser?: User;

}
