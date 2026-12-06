import type { Address, Size } from "@prisma/client";
import type { SerializedUserDto } from "../auth/auth.types.js";

export interface MemberProfileDto extends SerializedUserDto {
  addresses: Address[];
  stats: {
    ordersCount: number;
    wishlistCount: number;
  };
}

export interface UpdateProfileInput {
  name?: string;
  handle?: string;
  phone?: string;
  defaultSize?: Size;
  dropAlerts?: boolean;
}

export interface CreateAddressInput {
  label: string;
  recipient: string;
  line1: string;
  line2?: string | null;
  city: string;
  postal?: string;
  country: string;
  isDefault?: boolean;
}

export interface UpdateAddressInput {
  label?: string;
  recipient?: string;
  line1?: string;
  line2?: string | null;
  city?: string;
  postal?: string;
  country?: string;
  isDefault?: boolean;
}
