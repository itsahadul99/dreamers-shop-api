import { z } from "zod";

export const listProductsQuerySchema = z.object({
  category: z.string().trim().optional(),
  search: z.string().trim().max(80).optional(),
  sort: z
    .enum(["index", "price_asc", "price_desc", "gsm_desc"])
    .optional()
    .default("index"),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStockOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const productIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const createReviewBodySchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    quote: z.string().trim().min(10).max(600),
    city: z.string().trim().max(60).optional().default(""),
    /** Display name — required for guests, ignored for signed-in customers. */
    name: z.string().trim().min(2).max(60).optional(),
    /** Honeypot: real users never fill this hidden field; bots do. */
    website: z.string().max(200).optional().default(""),
  })
  .strict();
