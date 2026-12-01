import { Router } from "express";
import {
  Category,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  PromoType,
  Role,
  Size,
  StockLedgerReason,
  TicketStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/appError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { centsToDollars } from "../../utils/money.js";
import { formatSizeOut } from "../auth/auth.service.js";
import { serializeOrder } from "../checkout/checkout.service.js";
import { getOrCreateStoreSettings } from "../settings/settings.routes.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(Role.ADMIN));

const ALL_SIZES: Size[] = [Size.S, Size.M, Size.L, Size.XL, Size.XXL];

function parsePagination(
  query: Record<string, unknown>,
  defaultLimit = 10,
  maxLimit = 50
) {
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, Math.floor(rawLimit))
      : defaultLimit;
  return { page, limit, skip: (page - 1) * limit };
}

function buildPaginationMeta(total: number, page: number, limit: number) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  };
}

const CATEGORY_SINGULAR: Record<Category, string> = {
  [Category.HOODIES]: "Hoodie",
  [Category.CREWNECKS]: "Crewneck",
  [Category.TEES]: "Tee",
  [Category.JACKETS]: "Jacket",
};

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
    note: z.string().trim().max(240).optional().default(""),
  })
  .strict();

const cancelOrderBody = z
  .object({
    reason: z.string().trim().min(3).max(240).default("Cancelled by Studio Admin"),
  })
  .strict();

const updateSkuStockBody = z
  .object({
    stock: z.number().int().min(0).max(10000),
    note: z.string().trim().max(180).optional().default("Admin stock adjustment"),
  })
  .strict();

const createProductBody = z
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

const updateProductBody = z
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

const createVariantBody = z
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

const togglePromoBody = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

const adjustCreditBody = z
  .object({
    deltaCents: z.number().int().min(-1000000).max(1000000),
    note: z.string().trim().min(3).max(200),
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
      statusGroups,
      totalUsers,
      totalProducts,
      openTickets,
      waitlistCount,
      lowStockSkus,
      recentOrders,
    ] = await Promise.all([
      prisma.order.aggregate({
        where: {
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        _sum: { totalCents: true },
        _count: { id: true },
      }),
      prisma.order.groupBy({
        by: ["status"],
        _count: { id: true },
      }),
      prisma.user.count(),
      prisma.product.count(),
      prisma.supportTicket.count({ where: { status: TicketStatus.OPEN } }),
      prisma.dropWaitlist.count(),
      prisma.productSku.findMany({
        where: { stock: { lte: 3 } },
        orderBy: { stock: "asc" },
        take: 15,
        include: {
          variant: { include: { product: { select: { id: true, name: true } } } },
        },
      }),
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { items: true },
      }),
    ]);

    const revenueCents = ordersAgg._sum.totalCents ?? 0;
    const statusBreakdown = Object.fromEntries(
      statusGroups.map((g) => [g.status, g._count.id])
    );

    res.status(200).json({
      success: true,
      data: {
        revenueCents,
        revenue: centsToDollars(revenueCents),
        ordersCount: ordersAgg._count.id,
        statusBreakdown,
        totalUsers,
        totalProducts,
        openTickets,
        waitlistCount,
        lowStockSkus: lowStockSkus.map((s) => ({
          skuId: s.id,
          skuCode: s.skuCode,
          productId: s.variant.product.id,
          product: s.variant.product.name,
          variant: s.variant.name,
          size: formatSizeOut(s.size),
          stock: s.stock,
        })),
        recentOrders: recentOrders.map(serializeOrder),
      },
    });
  })
);

/**
 * GET /api/v1/admin/orders
 * Server-side pagination, status filter, and search.
 */
adminRouter.get(
  "/orders",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const status =
      typeof req.query.status === "string" && req.query.status !== "ALL"
        ? (req.query.status as OrderStatus)
        : undefined;
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const where: Record<string, unknown> = {};
    if (status && Object.values(OrderStatus).includes(status)) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: "insensitive" } },
        { recipientName: { contains: search, mode: "insensitive" } },
        { recipientEmail: { contains: search, mode: "insensitive" } },
        { trackingCode: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          items: true,
          events: { orderBy: { createdAt: "desc" } },
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        orders: orders.map((o) => ({
          ...serializeOrder(o),
          allowedNextStatuses: ALLOWED_TRANSITIONS[o.status] ?? [],
          events: o.events.map((e) => ({
            id: e.id,
            fromStatus: e.fromStatus,
            toStatus: e.toStatus,
            note: e.note,
            actorRole: e.actorRole,
            createdAt: e.createdAt.toISOString(),
          })),
        })),
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  })
);

/**
 * GET /api/v1/admin/orders/:orderNumber
 */
adminRouter.get(
  "/orders/:orderNumber",
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber },
      include: {
        items: true,
        events: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!order) {
      throw new AppError(404, "NOT_FOUND", "Order not found");
    }

    res.status(200).json({
      success: true,
      data: {
        order: {
          ...serializeOrder(order),
          allowedNextStatuses: ALLOWED_TRANSITIONS[order.status] ?? [],
          events: order.events.map((e) => ({
            id: e.id,
            fromStatus: e.fromStatus,
            toStatus: e.toStatus,
            note: e.note,
            actorRole: e.actorRole,
            createdAt: e.createdAt.toISOString(),
          })),
        },
      },
    });
  })
);

/**
 * PATCH /api/v1/admin/orders/:orderNumber/status
 * Enforces state machine, records OrderEvent + AuditLog, updates trackingCode.
 */
adminRouter.patch(
  "/orders/:orderNumber/status",
  validate({ body: updateOrderStatusBody }),
  asyncHandler(async (req, res) => {
    const { orderNumber } = req.params;
    const { status: nextStatus, trackingCode, note } = req.body;
    const actorId = req.user!.id;

    const updated = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.order.findUnique({
          where: { orderNumber },
          include: { items: true },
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

        // If transitioning to CANCELLED or REFUNDED, restore SKU stock & editionClaimed
        if (
          nextStatus === OrderStatus.CANCELLED ||
          nextStatus === OrderStatus.REFUNDED
        ) {
          for (const item of existing.items) {
            const sku = await tx.productSku.update({
              where: { id: item.skuId },
              data: { stock: { increment: item.qty } },
            });
            await tx.stockLedger.create({
              data: {
                skuId: item.skuId,
                delta: item.qty,
                newStock: sku.stock,
                reason: StockLedgerReason.ORDER_CANCEL_RELEASE,
                note: `Admin marked ${existing.orderNumber} as ${nextStatus}`,
                actorId,
              },
            });
            await tx.product.updateMany({
              where: { id: item.productId, editionClaimed: { gte: item.qty } },
              data: { editionClaimed: { decrement: item.qty } },
            });
          }

          if (existing.userId && existing.creditAppliedCents > 0) {
            await tx.user.update({
              where: { id: existing.userId },
              data: {
                storeCreditCents: { increment: existing.creditAppliedCents },
              },
            });
          }
        }

        const order = await tx.order.update({
          where: { id: existing.id },
          data: {
            status: nextStatus,
            ...(trackingCode ? { trackingCode } : {}),
            ...(nextStatus === OrderStatus.DELIVERED
              ? { paymentStatus: PaymentStatus.PAID }
              : {}),
            ...(nextStatus === OrderStatus.CANCELLED
              ? {
                  cancelledAt: new Date(),
                  cancelReason: note || "Cancelled by Studio Admin",
                  paymentStatus:
                    existing.paymentStatus === PaymentStatus.PAID
                      ? PaymentStatus.REFUNDED
                      : PaymentStatus.FAILED,
                }
              : {}),
            ...(nextStatus === OrderStatus.REFUNDED
              ? { paymentStatus: PaymentStatus.REFUNDED }
              : {}),
          },
          include: { items: true, events: { orderBy: { createdAt: "desc" } } },
        });

        await tx.orderEvent.create({
          data: {
            orderId: existing.id,
            fromStatus: existing.status,
            toStatus: nextStatus,
            note: note || `Status updated to ${nextStatus}`,
            actorRole: "ADMIN",
            actorId,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: "ORDER_STATUS_UPDATED",
            entityType: "Order",
            entityId: existing.orderNumber,
            meta: {
              from: existing.status,
              to: nextStatus,
              trackingCode: trackingCode ?? existing.trackingCode,
              note,
            },
          },
        });

        return order;
      },
      { maxWait: 10_000, timeout: 20_000 }
    );

    res.status(200).json({
      success: true,
      data: {
        order: {
          ...serializeOrder(updated),
          allowedNextStatuses: ALLOWED_TRANSITIONS[updated.status] ?? [],
        },
      },
    });
  })
);

/**
 * POST /api/v1/admin/orders/:orderNumber/cancel
 */
adminRouter.post(
  "/orders/:orderNumber/cancel",
  validate({ body: cancelOrderBody }),
  asyncHandler(async (req, res) => {
    req.body = {
      status: OrderStatus.CANCELLED,
      note: req.body.reason,
    };
    // Delegate cleanly through state-machine logic
    const { orderNumber } = req.params;
    const actorId = req.user!.id;

    const updated = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.order.findUnique({
          where: { orderNumber },
          include: { items: true },
        });
        if (!existing) {
          throw new AppError(404, "NOT_FOUND", `Order "${orderNumber}" not found`);
        }

        const allowed = ALLOWED_TRANSITIONS[existing.status] ?? [];
        if (!allowed.includes(OrderStatus.CANCELLED)) {
          throw new AppError(
            409,
            "INVALID_STATE_TRANSITION",
            `Order in status ${existing.status} cannot be cancelled`
          );
        }

        for (const item of existing.items) {
          const sku = await tx.productSku.update({
            where: { id: item.skuId },
            data: { stock: { increment: item.qty } },
          });
          await tx.stockLedger.create({
            data: {
              skuId: item.skuId,
              delta: item.qty,
              newStock: sku.stock,
              reason: StockLedgerReason.ORDER_CANCEL_RELEASE,
              note: `Admin cancelled ${existing.orderNumber}`,
              actorId,
            },
          });
          await tx.product.updateMany({
            where: { id: item.productId, editionClaimed: { gte: item.qty } },
            data: { editionClaimed: { decrement: item.qty } },
          });
        }

        if (existing.userId && existing.creditAppliedCents > 0) {
          await tx.user.update({
            where: { id: existing.userId },
            data: {
              storeCreditCents: { increment: existing.creditAppliedCents },
            },
          });
        }

        const order = await tx.order.update({
          where: { id: existing.id },
          data: {
            status: OrderStatus.CANCELLED,
            cancelledAt: new Date(),
            cancelReason: req.body.note,
            paymentStatus:
              existing.paymentStatus === PaymentStatus.PAID
                ? PaymentStatus.REFUNDED
                : PaymentStatus.FAILED,
          },
          include: { items: true },
        });

        await tx.orderEvent.create({
          data: {
            orderId: existing.id,
            fromStatus: existing.status,
            toStatus: OrderStatus.CANCELLED,
            note: req.body.note,
            actorRole: "ADMIN",
            actorId,
          },
        });

        return order;
      },
      { maxWait: 10_000, timeout: 20_000 }
    );

    res.status(200).json({
      success: true,
      data: { order: serializeOrder(updated) },
    });
  })
);

/**
 * GET /api/v1/admin/products
 * Server-side pagination, status filter, low/sold-out stock filter, and search.
 */
adminRouter.get(
  "/products",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 8, 50);
    const status =
      typeof req.query.status === "string" && req.query.status !== "ALL"
        ? (req.query.status as ProductStatus)
        : undefined;
    const stockFilter =
      typeof req.query.stock === "string"
        ? req.query.stock.toUpperCase()
        : undefined;
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const where: Record<string, unknown> = {};
    if (status && Object.values(ProductStatus).includes(status)) {
      where.status = status;
    }
    if (stockFilter === "LOW") {
      where.variants = {
        some: {
          skus: {
            some: { stock: { lte: 3 } },
          },
        },
      };
    } else if (stockFilter === "OUT") {
      where.variants = {
        some: {
          skus: {
            some: { stock: { lte: 0 } },
          },
        },
      };
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { id: { contains: search, mode: "insensitive" } },
        { tag: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { indexCode: "asc" }],
        skip,
        take: limit,
        include: {
          variants: {
            orderBy: { sortOrder: "asc" },
            include: { skus: true },
          },
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        products: products.map((p) => ({
          id: p.id,
          indexCode: p.indexCode,
          name: p.name,
          category: p.category,
          priceCents: p.priceCents,
          price: centsToDollars(p.priceCents),
          gsm: p.gsm,
          editionTotal: p.editionTotal,
          editionClaimed: p.editionClaimed,
          editionLeft: Math.max(0, p.editionTotal - p.editionClaimed),
          tint: p.tint,
          tag: p.tag,
          blurb: p.blurb,
          status: p.status,
          isActive: p.isActive,
          showOnRack: p.showOnRack,
          variants: p.variants.map((v) => ({
            id: v.id,
            name: v.name,
            swatch: v.swatch,
            image: v.image,
            skus: v.skus.map((s) => ({
              id: s.id,
              skuCode: s.skuCode,
              size: formatSizeOut(s.size),
              sizeCode: s.size,
              stock: s.stock,
              reservedStock: s.reservedStock,
            })),
          })),
        })),
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  })
);

/**
 * POST /api/v1/admin/products
 * Creates a new Product + initial Colorway Variant + auto-generated S–2XL SKUs + StockLedger.
 */
adminRouter.post(
  "/products",
  validate({ body: createProductBody }),
  asyncHandler(async (req, res) => {
    const actorId = req.user!.id;
    const body = req.body as z.infer<typeof createProductBody>;

    const created = await prisma.$transaction(
      async (tx) => {
        const count = await tx.product.count();
        const indexCode = String(count + 1).padStart(2, "0");

        const product = await tx.product.create({
          data: {
            id: body.id,
            indexCode,
            name: body.name,
            category: body.category,
            categorySingular: CATEGORY_SINGULAR[body.category],
            priceCents: body.priceCents,
            gsm: body.gsm,
            editionTotal: body.editionTotal,
            editionClaimed: 0,
            tint: body.tint,
            tag: body.tag ?? `${body.gsm} GSM · Limited Run`,
            blurb: body.blurb,
            status: body.status,
            isActive: body.status === ProductStatus.ACTIVE,
          },
        });

        const variant = await tx.productVariant.create({
          data: {
            id: body.variant.id,
            productId: product.id,
            name: body.variant.name,
            swatch: body.variant.swatch,
            image: body.variant.image,
            sortOrder: 0,
          },
        });

        const stockMap = body.initialStock ?? { S: 5, M: 10, L: 10, XL: 5, XXL: 2 };
        for (const sz of ALL_SIZES) {
          const qty = stockMap[sz] ?? 0;
          const sku = await tx.productSku.create({
            data: {
              variantId: variant.id,
              size: sz,
              skuCode: `DRM-${indexCode}-${variant.id.toUpperCase()}-${sz}`,
              stock: qty,
            },
          });
          if (qty > 0) {
            await tx.stockLedger.create({
              data: {
                skuId: sku.id,
                delta: qty,
                newStock: qty,
                reason: StockLedgerReason.INITIAL_STOCK,
                note: `Initial stock for ${product.name}`,
                actorId,
              },
            });
          }
        }

        await tx.auditLog.create({
          data: {
            actorId,
            action: "PRODUCT_CREATED",
            entityType: "Product",
            entityId: product.id,
            meta: { name: product.name, priceCents: product.priceCents },
          },
        });

        return tx.product.findUnique({
          where: { id: product.id },
          include: {
            variants: { include: { skus: true } },
          },
        });
      },
      { maxWait: 10_000, timeout: 20_000 }
    );

    res.status(201).json({
      success: true,
      data: { product: created },
    });
  })
);

/**
 * PATCH /api/v1/admin/products/:id
 */
adminRouter.patch(
  "/products/:id",
  validate({ body: updateProductBody }),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const actorId = req.user!.id;
    const patch = { ...req.body } as Record<string, unknown>;

    if (patch.status) {
      patch.isActive = patch.status === ProductStatus.ACTIVE;
    }
    if (patch.category) {
      patch.categorySingular = CATEGORY_SINGULAR[patch.category as Category];
    }

    const updated = await prisma.product.update({
      where: { id },
      data: patch,
      include: { variants: { include: { skus: true } } },
    });

    await prisma.auditLog.create({
      data: {
        actorId,
        action: "PRODUCT_UPDATED",
        entityType: "Product",
        entityId: id,
        meta: patch as object,
      },
    });

    res.status(200).json({
      success: true,
      data: { product: updated },
    });
  })
);

/**
 * POST /api/v1/admin/products/:id/variants
 */
adminRouter.post(
  "/products/:id/variants",
  validate({ body: createVariantBody }),
  asyncHandler(async (req, res) => {
    const productId = req.params.id;
    const actorId = req.user!.id;
    const body = req.body as z.infer<typeof createVariantBody>;

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { variants: true },
    });
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    const variant = await prisma.$transaction(
      async (tx) => {
        const created = await tx.productVariant.create({
          data: {
            id: body.id,
            productId,
            name: body.name,
            swatch: body.swatch,
            image: body.image,
            sortOrder: product.variants.length,
          },
        });

        for (const sz of ALL_SIZES) {
          const sku = await tx.productSku.create({
            data: {
              variantId: created.id,
              size: sz,
              skuCode: `DRM-${product.indexCode}-${created.id.toUpperCase()}-${sz}`,
              stock: body.defaultStockPerSize,
            },
          });
          if (body.defaultStockPerSize > 0) {
            await tx.stockLedger.create({
              data: {
                skuId: sku.id,
                delta: body.defaultStockPerSize,
                newStock: body.defaultStockPerSize,
                reason: StockLedgerReason.INITIAL_STOCK,
                note: `Added variant ${created.name}`,
                actorId,
              },
            });
          }
        }

        return tx.productVariant.findUnique({
          where: { id: created.id },
          include: { skus: true },
        });
      },
      { maxWait: 10_000, timeout: 20_000 }
    );

    res.status(201).json({
      success: true,
      data: { variant },
    });
  })
);

/**
 * PATCH /api/v1/admin/skus/:skuId/stock
 * Audited SKU stock update with StockLedger entry.
 */
adminRouter.patch(
  "/skus/:skuId/stock",
  validate({ body: updateSkuStockBody }),
  asyncHandler(async (req, res) => {
    const actorId = req.user!.id;
    const { skuId } = req.params;
    const { stock: nextStock, note } = req.body;

    const sku = await prisma.$transaction(async (tx) => {
      const existing = await tx.productSku.findUnique({ where: { id: skuId } });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "SKU not found");
      }

      const delta = nextStock - existing.stock;
      const updated = await tx.productSku.update({
        where: { id: skuId },
        data: { stock: nextStock },
      });

      if (delta !== 0) {
        await tx.stockLedger.create({
          data: {
            skuId,
            delta,
            newStock: nextStock,
            reason:
              delta > 0
                ? StockLedgerReason.RESTOCK
                : StockLedgerReason.MANUAL_ADJUSTMENT,
            note,
            actorId,
          },
        });
      }

      return updated;
    });

    res.status(200).json({
      success: true,
      data: { sku },
    });
  })
);

/**
 * GET /api/v1/admin/promos
 * Server-side pagination & search.
 */
adminRouter.get(
  "/promos",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const where = search
      ? {
          OR: [
            { code: { contains: search, mode: "insensitive" as const } },
            { description: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {};

    const [total, promos] = await Promise.all([
      prisma.promoCode.count({ where }),
      prisma.promoCode.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        promos,
        pagination: buildPaginationMeta(total, page, limit),
      },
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
 * PATCH /api/v1/admin/promos/:id
 */
adminRouter.patch(
  "/promos/:id",
  validate({ body: togglePromoBody }),
  asyncHandler(async (req, res) => {
    const promo = await prisma.promoCode.update({
      where: { id: req.params.id },
      data: { isActive: req.body.isActive },
    });

    res.status(200).json({
      success: true,
      data: { promo },
    });
  })
);

/**
 * GET /api/v1/admin/customers
 * Server-side pagination & search.
 */
adminRouter.get(
  "/customers",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const where = search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
            { handle: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {};

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          orders: {
            where: {
              status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
            },
            select: { totalCents: true },
          },
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        customers: users.map((u) => {
          const spentCents = u.orders.reduce((s, o) => s + o.totalCents, 0);
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            handle: u.handle,
            role: u.role,
            memberNo: `#${String(u.memberSeq).padStart(3, "0")}`,
            ordersCount: u.orders.length,
            totalSpent: centsToDollars(spentCents),
            storeCreditCents: u.storeCreditCents,
            storeCredit: centsToDollars(u.storeCreditCents),
            createdAt: u.createdAt.toISOString(),
          };
        }),
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  })
);

/**
 * PATCH /api/v1/admin/customers/:id/credit
 */
adminRouter.patch(
  "/customers/:id/credit",
  validate({ body: adjustCreditBody }),
  asyncHandler(async (req, res) => {
    const actorId = req.user!.id;
    const { id } = req.params;
    const { deltaCents, note } = req.body;

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new AppError(404, "NOT_FOUND", "Customer not found");
    }

    const nextCredit = Math.max(0, user.storeCreditCents + deltaCents);
    const updated = await prisma.user.update({
      where: { id },
      data: { storeCreditCents: nextCredit },
    });

    await prisma.auditLog.create({
      data: {
        actorId,
        action: "CUSTOMER_CREDIT_ADJUSTED",
        entityType: "User",
        entityId: id,
        meta: { deltaCents, nextCredit, note },
      },
    });

    res.status(200).json({
      success: true,
      data: {
        id: updated.id,
        storeCreditCents: updated.storeCreditCents,
        storeCredit: centsToDollars(updated.storeCreditCents),
      },
    });
  })
);

/**
 * GET /api/v1/admin/tickets
 * Server-side pagination, status filter, & search.
 */
adminRouter.get(
  "/tickets",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const status =
      typeof req.query.status === "string" && req.query.status !== "ALL"
        ? (req.query.status as TicketStatus)
        : undefined;
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const where: Record<string, unknown> = {};
    if (status && Object.values(TicketStatus).includes(status)) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { ticketNumber: { contains: search, mode: "insensitive" } },
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { topic: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, tickets] = await Promise.all([
      prisma.supportTicket.count({ where }),
      prisma.supportTicket.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        tickets,
        pagination: buildPaginationMeta(total, page, limit),
      },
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
 * GET /api/v1/admin/waitlist
 * Server-side pagination & email search.
 */
adminRouter.get(
  "/waitlist",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 15, 50);
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const where = search
      ? { email: { contains: search, mode: "insensitive" as const } }
      : {};

    const [total, entries] = await Promise.all([
      prisma.dropWaitlist.count({ where }),
      prisma.dropWaitlist.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        entries,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  })
);

/**
 * PATCH /api/v1/admin/settings
 */
adminRouter.patch(
  "/settings",
  validate({ body: updateSettingsBody }),
  asyncHandler(async (req, res) => {
    const actorId = req.user!.id;
    await getOrCreateStoreSettings();
    const updated = await prisma.storeSettings.update({
      where: { id: "default" },
      data: req.body,
    });

    await prisma.auditLog.create({
      data: {
        actorId,
        action: "STORE_SETTINGS_UPDATED",
        entityType: "StoreSettings",
        entityId: "default",
        meta: req.body as object,
      },
    });

    res.status(200).json({
      success: true,
      data: { settings: updated },
    });
  })
);
