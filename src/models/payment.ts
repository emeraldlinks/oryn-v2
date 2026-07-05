import { Workspace } from "./workspace";

export type Payment = {
  // @auto;primaryKey
  id?: number;
  // @index;not null
  workspaceId: number;
  // @index;not null
  contactId: number;
  // @length:100;not null
  paymentGateway: string;
  // @length:100;not null
  paymentGatewayPaymentId: string;
  // @length:100;nullable
  paymentGatewayOrderId?: string;
  // @length:100;nullable
  paymentGatewaySignature?: string;
  // @default:0
  amount: number;
  // @default:USD;length:3
  currency: string;
  // @default:false
  isRefunded: boolean;
  createdAt?: string;
  updatedAt?: string;

  // @relation manytoone:Workspace;foreignKey:workspaceId
  workspace?: Workspace;
};