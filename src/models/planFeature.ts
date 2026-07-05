import type { SubscriptionPlan } from "./subscriptionPlan";

export interface PlanFeature {

  // @auto;primaryKey
  id?: number;
  // @index;not null
  planId: number;
  // @length:100;not null
  featureKey: string;
  // @length:200;not null
  featureName: string;
  // @nullable
  description?: string;
  // @default:true
  isEnabled: boolean;
  createdAt?: string;
  updatedAt?: string;

  // @relation manytoone:SubscriptionPlan;foreignKey:planId;onDelete:CASCADE
  plan?: SubscriptionPlan;

}
