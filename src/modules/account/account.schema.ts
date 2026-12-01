import { z } from "zod";
import { sizeInputSchema } from "../auth/auth.schema.js";

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    handle: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^@?[a-zA-Z0-9._-]+$/, "Handle may only contain letters, numbers, . _ -")
      .optional(),
    phone: z.string().trim().max(30).optional(),
    defaultSize: sizeInputSchema.optional(),
    dropAlerts: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one profile field to update",
  });

export const createAddressSchema = z
  .object({
    label: z.string().trim().min(1).max(40),
    recipient: z.string().trim().min(2).max(80),
    line1: z.string().trim().min(3).max(160),
    line2: z.string().trim().max(120).optional().nullable(),
    city: z.string().trim().min(2).max(80),
    postal: z.string().trim().max(24).optional().default(""),
    country: z.string().trim().min(2).max(80),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export const updateAddressSchema = z
  .object({
    label: z.string().trim().min(1).max(40).optional(),
    recipient: z.string().trim().min(2).max(80).optional(),
    line1: z.string().trim().min(3).max(160).optional(),
    line2: z.string().trim().max(120).optional().nullable(),
    city: z.string().trim().min(2).max(80).optional(),
    postal: z.string().trim().max(24).optional(),
    country: z.string().trim().min(2).max(80).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one address field to update",
  });

export const addressIdParamsSchema = z.object({
  id: z.string().trim().min(1),
});
