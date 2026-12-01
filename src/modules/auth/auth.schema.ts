import { z } from "zod";
import { Size } from "@prisma/client";

export const sizeInputSchema = z
  .enum(["S", "M", "L", "XL", "2XL", "XXL"])
  .transform((val): Size => (val === "2XL" ? Size.XXL : (val as Size)));

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(160).toLowerCase(),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128)
      .regex(/[A-Za-z]/, "Password must contain at least one letter")
      .regex(/[0-9]/, "Password must contain at least one number"),
    handle: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^@?[a-zA-Z0-9._-]+$/, "Handle may only contain letters, numbers, . _ -")
      .optional(),
    phone: z.string().trim().max(30).optional().default(""),
    defaultSize: sizeInputSchema.optional().default(Size.M),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1).max(128),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20).max(256),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128)
      .regex(/[A-Za-z]/, "Password must contain at least one letter")
      .regex(/[0-9]/, "Password must contain at least one number"),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128)
      .regex(/[A-Za-z]/, "Password must contain at least one letter")
      .regex(/[0-9]/, "Password must contain at least one number"),
  })
  .strict();
