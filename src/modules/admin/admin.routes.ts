import { Router } from "express";
import { OrderStatus, PromoType, Role, TicketStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/appError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { centsToDollars } from "../../utils/money.js";
import { serializeOrder } from "../checkout/checkout.service.js";
import { getOrCreateStoreSettings } from "../settings/settings.routes.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(Role.ADMIN));

// Strict Order Status State Machine
const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING_PAYMENT]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.HAND_NUMBERED, OrderStatus.CANCELLED],
  [OrderStatus.HAND_NUMBERED]: [OrderStatus.DISPATCHED, OrderStatus.CANCELLED],
  [OrderStatus.DISPATCHED]: [OrderStatus.DELIVERED, OrderStatus.REFUNDED],
  [OrderStatus.DELIVERED]: [OrderStatus.REFUNDED],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REFUNDED]: [],
};

const updateOrderStatusBody = z
  .object({
    status: z.nativeEnum(OrderStatus),
    trackingCode: z.string().trim().min(4).max(64).optional(),
  })
  .strict();

const updateSkuStockBody = z
  .object({
    stock: z.number().int().min(0).max(10000),
  })
  .strict();

const createPromoBody = z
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

const updateTicketBody = z
  .object({
    status: z.nativeEnum(TicketStatus),
    adminReply: z.string().trim().max(2000).optional(),
  })
  .strict();

const updateSettingsBody = z
  .object({
    storeName: z.string().trim().min(2).max(80).optional(),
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

/**
 * GET /api/v1/admin/overview
 */
adminRouter.get(
  "/overview",
  asyncHandler(async (_req, res) => {
    const [
      ordersAgg,
      totalUsers,
      openTickets,
      waitlistCount,
      lowStockSkus,
    ] = await Promise.all([
      prisma.order.aggregate({
        where: {
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        _sum: { totalCents: true },
        _count: { id: true },
      }),
      prisma.user.count(),
      prisma.supportTicket.count({ where: { status: TicketStatus.OPEN } }),
      prisma.dropWaitlist.count(),
      prisma.productSku.findMany({
        where: { stock: { lte: 2 } },
        take: 15,
        include: {
          variant: { include: { product: { select: { name: true } } } },
        },
      }),
    ]);

    const revenueCents = ordersAgg._sum.totalCents ?? 0;

    res.status(200).json({
      success: true,
      data: {
        revenueCents,
        revenue: centsToDollars(revenueCents),
        ordersCount: ordersAgg._count.id,
        totalUsers,
        openTickets,
        waitlistCount,
        lowStockSkus: lowStockSkus.map((s) => ({
          skuId: s.id,
          skuCode: s.skuCode,
          product: s.variant.product.name,
          variant: s.variant.name,
          size: s.size,
          stock: s.stock,
        })),
      },
    });
  })
);

/**
 * GET /api/v1/admin/orders
 */
adminRouter.get(
  "/orders",
  asyncHandler(async (_req, res) => {
    const orders = await prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { items: true },
    });

    res.status(200).json({
      success: true,
      data: { orders: orders.map(serializeOrder) },
    });
  })
);

/**
 * PATCH /api/v1/admin/orders/:orderNumber/status
 */
adminRouter.patch(
  "/orders/:orderNumber/status",
  validate({ body: updateOrderStatusBody }),
  asyncHandler(async (req, res) => {
    const { orderNumber } = req.params;
    const { status: nextStatus, trackingCode } = req.body;

    const existing = await prisma.order.findUnique({
      where: { orderNumber },
    });
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", `Order "${orderNumber}" not found`);
    }

    const allowed = ALLOWED_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(
        409,
        "INVALID_STATE_TRANSITION",
        `Cannot transition order from ${existing.status} to ${nextStatus}`,
        { currentStatus: existing.status, allowedNext: allowed }
      );
    }

    const updated = await prisma.order.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(trackingCode ? { trackingCode } : {}),
      },
      include: { items: true },
    });

    res.status(200).json({
      success: true,
      data: { order: serializeOrder(updated) },
    });
  })
);

/**
 * PATCH /api/v1/admin/skus/:skuId/stock
 */
adminRouter.patch(
  "/skus/:skuId/stock",
  validate({ body: updateSkuStockBody }),
  asyncHandler(async (req, res) => {
    const sku = await prisma.productSku.update({
      where: { id: req.params.skuId },
      data: { stock: req.body.stock },
    });

    res.status(200).json({
      success: true,
      data: { sku },
    });
  })
);

/**
 * POST /api/v1/admin/promos
 */
adminRouter.post(
  "/promos",
  validate({ body: createPromoBody }),
  asyncHandler(async (req, res) => {
    const promo = await prisma.promoCode.create({
      data: {
        code: req.body.code,
        description: req.body.description,
        type: req.body.type,
        value: req.body.value,
        minSubtotalCents: req.body.minSubtotalCents,
        maxUses: req.body.maxUses ?? null,
        perUserLimit: req.body.perUserLimit,
        expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
      },
    });

    res.status(201).json({
      success: true,
      data: { promo },
    });
  })
);

/**
 * GET /api/v1/admin/tickets
 */
adminRouter.get(
  "/tickets",
  asyncHandler(async (_req, res) => {
    const tickets = await prisma.supportTicket.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    res.status(200).json({
      success: true,
      data: { tickets },
    });
  })
);

/**
 * PATCH /api/v1/admin/tickets/:id
 */
adminRouter.patch(
  "/tickets/:id",
  validate({ body: updateTicketBody }),
  asyncHandler(async (req, res) => {
    const ticket = await prisma.supportTicket.update({
      where: { id: req.params.id },
      data: {
        status: req.body.status,
        ...(req.body.adminReply !== undefined
          ? { adminReply: req.body.adminReply }
          : {}),
      },
    });

    res.status(200).json({
      success: true,
      data: { ticket },
    });
  })
);

/**
 * PATCH /api/v1/admin/settings
 * Super Admin can switch store currency (USD, BDT, EUR, GBP...), exchange rate,
 * shipping thresholds, and optional signup bonus anytime.
 */
adminRouter.patch(
  "/settings",
  validate({ body: updateSettingsBody }),
  asyncHandler(async (req, res) => {
    await getOrCreateStoreSettings();
    const updated = await prisma.storeSettings.update({
      where: { id: "default" },
      data: req.body,
    });

    res.status(200).json({
      success: true,
      data: { settings: updated },
    });
  })
);
