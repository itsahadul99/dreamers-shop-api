import { DeliveryZone, PaymentMethod, ShippingMethod } from "@prisma/client";
import { z } from "zod";
import { sizeInputSchema } from "../auth/auth.schema.js";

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

const deliveryZoneSchema = z
  .enum(["inside-dhaka", "outside-dhaka", "INSIDE_DHAKA", "OUTSIDE_DHAKA"])
  .transform((v) =>
    v.toUpperCase().replace("-", "_") === "INSIDE_DHAKA"
      ? DeliveryZone.INSIDE_DHAKA
      : DeliveryZone.OUTSIDE_DHAKA
  );

const paymentMethodSchema = z
  .enum(["card", "wallet", "cod", "CARD", "WALLET", "COD"])
  .transform((v) => {
    const up = v.toUpperCase();
    if (up === "WALLET") return PaymentMethod.WALLET;
    if (up === "COD") return PaymentMethod.COD;
    return PaymentMethod.CARD;
  });

export const quoteBodySchema = z
  .object({
    items: z.array(checkoutItemSchema).min(1).optional(),
    shippingMethod: shippingMethodSchema.default("STANDARD" as never),
    deliveryZone: deliveryZoneSchema.optional(),
    promoCode: z.string().trim().max(40).optional(),
    applyStoreCredit: z.boolean().optional().default(false),
    email: z.string().trim().email().optional(),
  })
  .strict();

export const placeOrderBodySchema = z
  .object({
    items: z.array(checkoutItemSchema).min(1).optional(),
    recipientName: z.string().trim().min(2).max(80),
    recipientEmail: z.string().trim().email().max(160),
    recipientPhone: z.string().trim().max(30).optional().default(""),
    shippingAddress: z.string().trim().min(6).max(320),
    shippingMethod: shippingMethodSchema.default("STANDARD" as never),
    deliveryZone: deliveryZoneSchema.optional(),
    paymentMethod: paymentMethodSchema.default("COD" as never),
    cardLast4: z
      .string()
      .regex(/^\d{4}$/)
      .optional(),
    promoCode: z.string().trim().max(40).optional(),
    applyStoreCredit: z.boolean().optional().default(false),
  })
  .strict();
