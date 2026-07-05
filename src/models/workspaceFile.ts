import type { User } from "./user";
import type { Workspace } from "./workspace";

export interface WorkspaceFile {
  id?: number;
 // @index;not null
  workspaceId: number;
  //@nullable;index
  uploadedById?: number;
  //@length:255;not null
  fileName: string;
  //@length:50;not null
  fileType: string;
  //@nullable
  fileSize?: number;
  //@length:500;not null
  fileUrl: string;
  //@nullable;length:500
  cloudinaryPublicId?: string;
  //@nullable;length:500
  description?: string;
  //@nullable;length:200
  folder?: string;
  //@nullable;json
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
 // @softDelete
  deletedAt?: string;

  //@relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
  //@relation manytoone:User;foreignKey:uploadedById
  uploadedBy?: User;
}
