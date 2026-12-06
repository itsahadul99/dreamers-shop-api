import type { PromoCode, PromoType } from "@prisma/client";

export interface PromoEvaluationResult {
  promo: PromoCode;
  discountCents: number;
  freeShipping: boolean;
}

export interface ValidatePromoInput {
  code: string;
  subtotalCents: number;
  email?: string;
}

export interface ValidatePromoResponseDto {
  code: string;
  description: string;
  type: PromoType;
  value: number;
  discountCents: number;
  discount: number;
  freeShipping: boolean;
}
