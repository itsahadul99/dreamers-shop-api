import { z } from "zod";

export const orderNumberParamSchema = z.object({
  orderNumber: z.string().trim().min(4),
});

export const cancelOrderBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(240)
      .optional()
      .default("Cancelled by customer"),
  })
  .strict();
