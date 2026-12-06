import { PromoType, type Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { applyPercentDiscount, centsToDollars } from "../../utils/money.js";
import type {
  PromoEvaluationResult,
  ValidatePromoInput,
  ValidatePromoResponseDto,
} from "./promos.types.js";

export type { PromoEvaluationResult };

export async function evaluatePromoCode(
  tx: Prisma.TransactionClient | typeof prisma,
  rawCode: string,
  subtotalCents: number,
  identity: { userId?: string; email?: string }
): Promise<PromoEvaluationResult> {
  const code = rawCode.trim().toUpperCase();
  const promo = await tx.promoCode.findUnique({ where: { code } });

  if (!promo || !promo.isActive) {
    throw new AppError(400, "INVALID_PROMO", `Promo code "${code}" is not valid`);
  }

  const now = new Date();
  if (promo.startsAt && promo.startsAt > now) {
    throw new AppError(
      400,
      "INVALID_PROMO",
      `Promo code "${code}" is not active yet`
    );
  }

  if (promo.expiresAt && promo.expiresAt <= now) {
    throw new AppError(400, "INVALID_PROMO", `Promo code "${code}" has expired`);
  }

  if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
    throw new AppError(
      400,
      "INVALID_PROMO",
      `Promo code "${code}" has reached its redemption limit`
    );
  }

  if (subtotalCents < promo.minSubtotalCents) {
    throw new AppError(
      400,
      "INVALID_PROMO",
      `Promo "${code}" requires a minimum order of $${centsToDollars(
        promo.minSubtotalCents
      )}`
    );
  }

  if (promo.perUserLimit > 0 && (identity.userId || identity.email)) {
    const priorUses = await tx.promoRedemption.count({
      where: {
        promoId: promo.id,
        ...(identity.userId
          ? { userId: identity.userId }
          : { guestEmail: identity.email?.toLowerCase() }),
      },
    });
    if (priorUses >= promo.perUserLimit) {
      throw new AppError(
        400,
        "INVALID_PROMO",
        `You have already used promo code "${code}" the maximum number of times`
      );
    }
  }

  let discountCents = 0;
  let freeShipping = false;

  if (promo.type === PromoType.PERCENT) {
    discountCents = applyPercentDiscount(subtotalCents, promo.value);
  } else if (promo.type === PromoType.FIXED_CENTS) {
    discountCents = Math.min(subtotalCents, promo.value);
  } else if (promo.type === PromoType.FREE_SHIPPING) {
    freeShipping = true;
  }

  return { promo, discountCents, freeShipping };
}

export const promosService = {
  async validatePromo(
    input: ValidatePromoInput,
    identity: { userId?: string; email?: string }
  ): Promise<ValidatePromoResponseDto> {
    const result = await evaluatePromoCode(
      prisma,
      input.code,
      input.subtotalCents,
      {
        userId: identity.userId,
        email: input.email ?? identity.email,
      }
    );

    return {
      code: result.promo.code,
      description: result.promo.description,
      type: result.promo.type,
      value: result.promo.value,
      discountCents: result.discountCents,
      discount: centsToDollars(result.discountCents),
      freeShipping: result.freeShipping,
    };
  },
};
