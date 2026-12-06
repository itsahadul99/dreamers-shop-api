import { z } from "zod";

export const validatePromoBodySchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    subtotalCents: z.number().int().min(0),
    email: z.string().trim().email().optional(),
  })
  .strict();
