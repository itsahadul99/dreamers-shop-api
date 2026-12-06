import { z } from "zod";
import { sizeInputSchema } from "../auth/auth.schema.js";

export const addCartItemSchema = z
  .object({
    productId: z.string().trim().min(1),
    variantId: z.string().trim().min(1).optional(),
    size: sizeInputSchema.default("M" as never),
    qty: z.number().int().min(1).max(10).default(1),
  })
  .strict();

export const updateCartQtySchema = z
  .object({
    qty: z.number().int().min(0).max(10),
  })
  .strict();

export const skuParamSchema = z.object({
  skuId: z.string().trim().min(1),
});
