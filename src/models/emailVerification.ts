export interface EmailVerification {
  id?: number;
  userId: number;
  email: string;
  token: string;
  expiresAt: string;
  used: boolean;
  createdAt?: string;
}
