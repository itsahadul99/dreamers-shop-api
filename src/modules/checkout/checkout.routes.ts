import { Router } from "express";
import { PaymentMethod, ShippingMethod } from "@prisma/client";
import { z } from "zod";
import { optionalAuth } from "../../middleware/auth.js";
import { checkoutLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sizeInputSchema } from "../auth/auth.schema.js";
import { GUEST_CART_COOKIE } from "../cart/cart.service.js";
import { checkoutService } from "./checkout.service.js";

export const checkoutRouter = Router();

const checkoutItemSchema = z
  .object({
    productId: z.string().trim().min(1),
    variantId: z.string().trim().min(1).optional(),
    size: sizeInputSchema,
    qty: z.number().int().min(1).max(10),
  })
  .strict();

const shippingMethodSchema = z
  .enum(["standard", "express", "STANDARD", "EXPRESS"])
  .transform((v) =>
    v.toUpperCase() === "EXPRESS"
      ? ShippingMethod.EXPRESS
      : ShippingMethod.STANDARD
  );

const paymentMethodSchema = z
  .enum(["card", "wallet", "cod", "CARD", "WALLET", "COD"])
  .transform((v) => {
    const up = v.toUpperCase();
    if (up === "WALLET") return PaymentMethod.WALLET;
    if (up === "COD") return PaymentMethod.COD;
    return PaymentMethod.CARD;
  });

const quoteBodySchema = z
  .object({
    items: z.array(checkoutItemSchema).min(1).optional(),
    shippingMethod: shippingMethodSchema.default("STANDARD" as never),
    promoCode: z.string().trim().max(40).optional(),
    applyStoreCredit: z.boolean().optional().default(false),
    email: z.string().trim().email().optional(),
  })
  .strict();

const placeOrderBodySchema = z
  .object({
    items: z.array(checkoutItemSchema).min(1).optional(),
    recipientName: z.string().trim().min(2).max(80),
    recipientEmail: z.string().trim().email().max(160),
    recipientPhone: z.string().trim().max(30).optional().default(""),
    shippingAddress: z.string().trim().min(6).max(320),
    shippingMethod: shippingMethodSchema.default("STANDARD" as never),
    paymentMethod: paymentMethodSchema.default("CARD" as never),
    cardLast4: z
      .string()
      .regex(/^\d{4}$/)
      .optional(),
    promoCode: z.string().trim().max(40).optional(),
    applyStoreCredit: z.boolean().optional().default(false),
  })
  .strict();

function getGuestToken(req: import("express").Request): string | undefined {
  return (
    (req.cookies?.[GUEST_CART_COOKIE] as string | undefined) ||
    req.header("x-guest-cart-id")?.trim() ||
    undefined
  );
}

checkoutRouter.post(
  "/quote",
  optionalAuth,
  validate({ body: quoteBodySchema }),
  asyncHandler(async (req, res) => {
    const quote = await checkoutService.getQuote(
      { userId: req.user?.id, guestToken: getGuestToken(req) },
      req.body
    );

    res.status(200).json({
      success: true,
      data: { quote },
    });
  })
);

checkoutRouter.post(
  "/",
  checkoutLimiter,
  optionalAuth,
  validate({ body: placeOrderBodySchema }),
  asyncHandler(async (req, res) => {
    const idempotencyKey = req.header("idempotency-key")?.trim() || undefined;
    const result = await checkoutService.placeOrder(
      { userId: req.user?.id, guestToken: getGuestToken(req) },
      req.body,
      idempotencyKey
    );

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      data: {
        order: result.order,
        idempotentReplay: result.idempotentReplay,
      },
    });
  })
);
