import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { optionalAuth } from "../../middleware/auth.js";
import { promoLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { centsToDollars } from "../../utils/money.js";
import { evaluatePromoCode } from "./promos.service.js";

export const promosRouter = Router();

const validatePromoBody = z
  .object({
    code: z.string().trim().min(2).max(40),
    subtotalCents: z.number().int().min(0),
    email: z.string().trim().email().optional(),
  })
  .strict();

promosRouter.post(
  "/validate",
  promoLimiter,
  optionalAuth,
  validate({ body: validatePromoBody }),
  asyncHandler(async (req, res) => {
    const { code, subtotalCents, email } = req.body;

    const result = await evaluatePromoCode(prisma, code, subtotalCents, {
      userId: req.user?.id,
      email: email ?? req.user?.email,
    });

    res.status(200).json({
      success: true,
      data: {
        code: result.promo.code,
        description: result.promo.description,
        type: result.promo.type,
        value: result.promo.value,
        discountCents: result.discountCents,
        discount: centsToDollars(result.discountCents),
        freeShipping: result.freeShipping,
      },
    });
  })
);
