import {
  Category,
  OrderStatus,
  ProductStatus,
  PromoType,
  TicketStatus,
} from "@prisma/client";
import { z } from "zod";

export const updateOrderStatusBodySchema = z
  .object({
    status: z.nativeEnum(OrderStatus),
    trackingCode: z.string().trim().min(4).max(64).optional(),
    note: z.string().trim().max(240).optional().default(""),
  })
  .strict();

export const cancelOrderBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3)
      .max(240)
      .default("Cancelled by Studio Admin"),
  })
  .strict();

export const updateSkuStockBodySchema = z
  .object({
    stock: z.number().int().min(0).max(10000),
    note: z
      .string()
      .trim()
      .max(180)
      .optional()
      .default("Admin stock adjustment"),
  })
  .strict();

export const createProductBodySchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens"),
    name: z.string().trim().min(2).max(100),
    category: z.nativeEnum(Category),
    priceCents: z.number().int().min(100),
    gsm: z.number().int().min(120).max(1200).default(520),
    editionTotal: z.number().int().min(1).max(10000).default(120),
    tint: z.string().trim().min(4).max(20).default("#e8642a"),
    tag: z.string().trim().max(80).optional().nullable(),
    blurb: z.string().trim().min(10).max(800),
    status: z.nativeEnum(ProductStatus).optional().default(ProductStatus.ACTIVE),
    variant: z
      .object({
        id: z
          .string()
          .trim()
          .min(2)
          .max(64)
          .regex(/^[a-z0-9-]+$/),
        name: z.string().trim().min(2).max(60),
        swatch: z.string().trim().min(4).max(20).default("#1c1d20"),
        image: z.string().trim().min(2).max(500),
      })
      .strict(),
    initialStock: z
      .object({
        S: z.number().int().min(0).max(5000).default(5),
        M: z.number().int().min(0).max(5000).default(10),
        L: z.number().int().min(0).max(5000).default(10),
        XL: z.number().int().min(0).max(5000).default(5),
        XXL: z.number().int().min(0).max(5000).default(2),
      })
      .optional(),
  })
  .strict();

export const updateProductBodySchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    category: z.nativeEnum(Category).optional(),
    priceCents: z.number().int().min(100).optional(),
    gsm: z.number().int().min(120).max(1200).optional(),
    editionTotal: z.number().int().min(1).max(10000).optional(),
    tint: z.string().trim().min(4).max(20).optional(),
    tag: z.string().trim().max(80).optional().nullable(),
    blurb: z.string().trim().min(10).max(800).optional(),
    status: z.nativeEnum(ProductStatus).optional(),
    showOnRack: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "Provide at least one product field to update",
  });

export const createVariantBodySchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9-]+$/),
    name: z.string().trim().min(2).max(60),
    swatch: z.string().trim().min(4).max(20).default("#1c1d20"),
    image: z.string().trim().min(2).max(500),
    defaultStockPerSize: z.number().int().min(0).max(1000).optional().default(5),
  })
  .strict();

export const createPromoBodySchema = z
  .object({
    code: z.string().trim().min(3).max(40).toUpperCase(),
    description: z.string().trim().min(3).max(160),
    type: z.nativeEnum(PromoType),
    value: z.number().int().min(0),
    minSubtotalCents: z.number().int().min(0).optional().default(0),
    maxUses: z.number().int().min(1).optional().nullable(),
    perUserLimit: z.number().int().min(1).optional().default(1),
    expiresAt: z.string().datetime().optional().nullable(),
  })
  .strict();

export const togglePromoBodySchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export const adjustCreditBodySchema = z
  .object({
    deltaCents: z.number().int().min(-1000000).max(1000000),
    note: z.string().trim().min(3).max(200),
  })
  .strict();

export const updateTicketBodySchema = z
  .object({
    status: z.nativeEnum(TicketStatus),
    adminReply: z.string().trim().max(2000).optional(),
  })
  .strict();

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Must be a valid 6-digit hex color like #eb9a3c");

export const updateSettingsBodySchema = z
  .object({
    storeName: z.string().trim().min(2).max(80).optional(),
    shortMark: z.string().trim().min(2).max(20).optional(),
    tagline: z.string().trim().min(2).max(120).optional(),
    collectionLabel: z.string().trim().min(2).max(40).optional(),
    supportEmail: z.string().trim().email().max(120).optional(),
    logoUrl: z
      .string()
      .trim()
      .max(500)
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),
    brandAccent: hexColor.optional(),
    brandSecondary: hexColor.optional(),
    brandPageBg: hexColor.optional(),
    brandInk: hexColor.optional(),
    brandSoftInk: hexColor.optional(),
    heroHeadlineSmall: z.string().trim().min(1).max(40).optional(),
    heroHeadlineBig: z.string().trim().min(1).max(30).optional(),
    heroBadgeLeft: z.string().trim().min(1).max(60).optional(),
    heroBadgeRight: z.string().trim().min(1).max(60).optional(),
    footerBlurb: z.string().trim().min(10).max(320).optional(),
    currencyCode: z.string().trim().min(3).max(5).toUpperCase().optional(),
    currencySymbol: z.string().trim().min(1).max(6).optional(),
    currencyLocale: z.string().trim().min(2).max(16).optional(),
    exchangeRate: z.number().positive().max(100000).optional(),
    freeShippingThresholdCents: z.number().int().min(0).optional(),
    standardShippingCents: z.number().int().min(0).optional(),
    expressShippingCents: z.number().int().min(0).optional(),
    signupBonusCents: z.number().int().min(0).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "Provide at least one setting field to update",
  });
