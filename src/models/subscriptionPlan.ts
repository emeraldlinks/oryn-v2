import type { Subscription } from "./subscription";
import type { PlanFeature } from "./planFeature";

export interface SubscriptionPlan {

  // @auto;primaryKey
  id?: number;
  // @nullable;index
  workspaceId?: number;
  // @unique;length:200;not null
  name: string;
  // @nullable
  description?: string;
  price: number;
  // @default:USD;length:3
  currency: string;
  // @length:20;not null;default:monthly
  billingCycle: string;
  // @json;nullable
  features?: string[];
  // @default:true
  active: boolean;
  // @default:0
  sortOrder: number;
  // @default:false
  isPopular: boolean;
  // @default:0
  trialDays: number;
  // @default:false
  isGlobal: boolean;
  createdAt?: string;
  updatedAt?: string;

  // @relation onetomany:Subscription;foreignKey:planId
  subscriptions?: Subscription[];
  // @relation onetomany:PlanFeature;foreignKey:planId
  planFeatures?: PlanFeature[];

}
