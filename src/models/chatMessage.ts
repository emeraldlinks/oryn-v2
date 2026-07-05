import type { Contact } from "./contact";
import type { User } from "./user";
import type { Workspace } from "./workspace";

export interface ChatMessage {

 // @auto;primaryKey
  id?: number;
 // @index;not null
  workspaceId: number;
 // @length:100;index
  conversationId: string;
 // @default:livechat;enum:(livechat,staff,staff_client)
  conversationType: string;
 // @nullable;length:100
  visitorId?: string;
 // @nullable;length:200
  visitorName?: string;
 // @nullable;length:255
  visitorEmail?: string;
 // @nullable;index
  contactId?: number;
 // @nullable;index
  userId?: number;
 // @not null
  body: string;
 // @default:visitor;enum:(visitor,agent,system,client)
  sender: string;
 // @nullable;length:500
  fileUrl?: string;
 // @nullable;length:255
  fileName?: string;
 // @nullable
  readAt?: string;
  createdAt?: string;
  updatedAt?: string;

 // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
 // @relation manytoone:Contact;foreignKey:contactId
  contact?: Contact;
 // @relation manytoone:User;foreignKey:userId
  user?: User;

}
