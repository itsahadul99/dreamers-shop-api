import type { Role, Size } from "@prisma/client";

export interface SerializedUserDto {
  id: string;
  email: string;
  name: string;
  handle: string;
  phone: string;
  role: Role;
  isSuperAdmin: boolean;
  tier: "Founding Dreamer" | "Lucid Member";
  memberNo: string;
  defaultSize: string;
  dropAlerts: boolean;
  storeCreditCents: number;
  storeCredit: number;
  emailVerified: boolean;
  joinedDate: string;
  createdAt: string;
}

export interface AuthSessionMeta {
  userAgent?: string;
  ipAddress?: string;
  familyId?: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  handle?: string;
  phone?: string;
  defaultSize?: Size;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthSessionResult {
  user: SerializedUserDto;
  accessToken: string;
  rawRefreshToken: string;
  expiresAt: Date;
}
