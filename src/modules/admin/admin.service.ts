import {
  Category,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  Size,
  StockLedgerReason,
  TicketStatus,
} from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { centsToDollars } from "../../utils/money.js";
import { formatSizeOut } from "../auth/auth.service.js";
import { normalizeSpecs } from "../catalog/catalog.service.js";
import { serializeOrder } from "../checkout/checkout.service.js";
import { emailService } from "../email/email.service.js";
import { getOrCreateStoreSettings } from "../settings/settings.service.js";
import type {
  AdjustCreditInput,
  CreateProductInput,
  CreatePromoInput,
  CreateVariantInput,
  PaginationMetaDto,
  PaginationParams,
  UpdateOrderStatusInput,
  UpdateProductInput,
  UpdateSettingsInput,
  UpdateSkuStockInput,
  UpdateTicketInput,
} from "./admin.types.js";

const ALL_SIZES: Size[] = [Size.S, Size.M, Size.L, Size.XL, Size.XXL];

const CATEGORY_SINGULAR: Record<Category, string> = {
  [Category.HOODIES]: "Hoodie",
  [Category.CREWNECKS]: "Crewneck",
  [Category.TEES]: "Tee",
  [Category.JACKETS]: "Jacket",
};

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING_PAYMENT]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.HAND_NUMBERED, OrderStatus.CANCELLED],
  [OrderStatus.HAND_NUMBERED]: [OrderStatus.DISPATCHED, OrderStatus.CANCELLED],
  [OrderStatus.DISPATCHED]: [OrderStatus.DELIVERED, OrderStatus.REFUNDED],
  [OrderStatus.DELIVERED]: [OrderStatus.REFUNDED],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REFUNDED]: [],
};

function parsePagination(
  query: Record<string, unknown>,
  defaultLimit = 10,
  maxLimit = 50
): PaginationParams {
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, Math.floor(rawLimit))
      : defaultLimit;
  return { page, limit, skip: (page - 1) * limit };
}

function buildPaginationMeta(
  total: number,
  page: number,
  limit: number
): PaginationMetaDto {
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

function serializeOrderEvents(
  events: Array<{
    id: string;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    note: string;
    actorRole: string;
    createdAt: Date;
  }>
) {
  return events.map((e) => ({
    id: e.id,
    fromStatus: e.fromStatus,
    toStatus: e.toStatus,
    note: e.note,
    actorRole: e.actorRole,
    createdAt: e.createdAt.toISOString(),
  }));
}

export const adminService = {
  async listReviews() {
    const rows = await prisma.review.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { product: { select: { name: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      productId: r.productId,
      productName: r.product.name,
      author: r.authorName,
      city: r.city,
      rating: r.rating,
      quote: r.quote,
      verifiedPurchase: r.verifiedPurchase,
      isGuest: r.userId === null,
      createdAt: r.createdAt.toISOString(),
    }));
  },

  async deleteReview(id: string) {
    const found = await prisma.review.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!found) throw new AppError(404, "NOT_FOUND", "Review not found");
    await prisma.review.delete({ where: { id } });
    return { id };
  },

  async getOverview() {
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
          variant: {
            include: { product: { select: { id: true, name: true } } },
          },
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

    return {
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
    };
  },

  async listOrders(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query, 10, 50);
    const status =
      typeof query.status === "string" && query.status !== "ALL"
        ? (query.status as OrderStatus)
        : undefined;
    const search =
      typeof query.search === "string" ? query.search.trim() : "";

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

    return {
      orders: orders.map((o) => ({
        ...serializeOrder(o),
        allowedNextStatuses: ALLOWED_TRANSITIONS[o.status] ?? [],
        events: serializeOrderEvents(o.events),
      })),
      pagination: buildPaginationMeta(total, page, limit),
    };
  },

  async getOrder(orderNumber: string) {
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: true,
        events: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!order) {
      throw new AppError(404, "NOT_FOUND", "Order not found");
    }

    return {
      ...serializeOrder(order),
      allowedNextStatuses: ALLOWED_TRANSITIONS[order.status] ?? [],
      events: serializeOrderEvents(order.events),
    };
  },

  async updateOrderStatus(
    actorId: string,
    orderNumber: string,
    input: UpdateOrderStatusInput
  ) {
    const { status: nextStatus, trackingCode, note = "" } = input;

    const updated = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.order.findUnique({
          where: { orderNumber },
          include: { items: true },
        });
        if (!existing) {
          throw new AppError(
            404,
            "NOT_FOUND",
            `Order "${orderNumber}" not found`
          );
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

    const serialized = serializeOrder(updated);

    await emailService.sendOrderStatusUpdateEmail({
      orderNumber: serialized.id,
      recipientName: serialized.recipientName,
      recipientEmail: serialized.recipientEmail,
      statusLabel: serialized.status,
      trackingCode: serialized.trackingCode,
      note: note || undefined,
    });

    return {
      ...serialized,
      allowedNextStatuses: ALLOWED_TRANSITIONS[updated.status] ?? [],
    };
  },

  async cancelOrder(actorId: string, orderNumber: string, reason: string) {
    return this.updateOrderStatus(actorId, orderNumber, {
      status: OrderStatus.CANCELLED,
      note: reason,
    });
  },

  async listProducts(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query, 8, 50);
    const status =
      typeof query.status === "string" && query.status !== "ALL"
        ? (query.status as ProductStatus)
        : undefined;
    const stockFilter =
      typeof query.stock === "string" ? query.stock.toUpperCase() : undefined;
    const search =
      typeof query.search === "string" ? query.search.trim() : "";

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

    return {
      products: products.map((p) => ({
        id: p.id,
        indexCode: p.indexCode,
        name: p.name,
        category: p.category,
        categorySingular: p.categorySingular,
        priceCents: p.priceCents,
        price: centsToDollars(p.priceCents),
        gsm: p.gsm,
        editionTotal: p.editionTotal,
        editionClaimed: p.editionClaimed,
        editionLeft: Math.max(0, p.editionTotal - p.editionClaimed),
        tint: p.tint,
        tag: p.tag,
        blurb: p.blurb,
        specs: normalizeSpecs(p.specs),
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
    };
  },

  async createProduct(actorId: string, body: CreateProductInput) {
    return prisma.$transaction(
      async (tx) => {
        const count = await tx.product.count();
        const indexCode = String(count + 1).padStart(2, "0");

        const product = await tx.product.create({
          data: {
            id: body.id,
            indexCode,
            name: body.name,
            category: body.category,
            categorySingular:
              body.categorySingular ?? CATEGORY_SINGULAR[body.category],
            priceCents: body.priceCents,
            gsm: body.gsm,
            editionTotal: body.editionTotal,
            editionClaimed: 0,
            tint: body.tint,
            tag:
              body.tag ??
              (body.gsm > 0 ? `${body.gsm} GSM · Limited Run` : null),
            blurb: body.blurb,
            specs: body.specs,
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

        const stockMap = body.initialStock ?? {
          S: 5,
          M: 10,
          L: 10,
          XL: 5,
          XXL: 2,
        };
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
  },

  async updateProduct(
    actorId: string,
    id: string,
    input: UpdateProductInput
  ) {
    const patch: Record<string, unknown> = { ...input };
    if (patch.status) {
      patch.isActive = patch.status === ProductStatus.ACTIVE;
    }
    if (patch.category && !patch.categorySingular) {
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

    return updated;
  },

  async createVariant(
    actorId: string,
    productId: string,
    body: CreateVariantInput
  ) {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { variants: true },
    });
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    return prisma.$transaction(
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
  },

  async updateSkuStock(
    actorId: string,
    skuId: string,
    input: UpdateSkuStockInput
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.productSku.findUnique({ where: { id: skuId } });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "SKU not found");
      }

      const delta = input.stock - existing.stock;
      const updated = await tx.productSku.update({
        where: { id: skuId },
        data: { stock: input.stock },
      });

      if (delta !== 0) {
        await tx.stockLedger.create({
          data: {
            skuId,
            delta,
            newStock: input.stock,
            reason:
              delta > 0
                ? StockLedgerReason.RESTOCK
                : StockLedgerReason.MANUAL_ADJUSTMENT,
            note: input.note,
            actorId,
          },
        });
      }

      return updated;
    });
  },

  async listPromos(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query, 10, 50);
    const search =
      typeof query.search === "string" ? query.search.trim() : "";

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

    return {
      promos,
      pagination: buildPaginationMeta(total, page, limit),
    };
  },

  async createPromo(input: CreatePromoInput) {
    return prisma.promoCode.create({
      data: {
        code: input.code,
        description: input.description,
        type: input.type,
        value: input.value,
        minSubtotalCents: input.minSubtotalCents,
        maxUses: input.maxUses ?? null,
        perUserLimit: input.perUserLimit,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      },
    });
  },

  async togglePromo(id: string, isActive: boolean) {
    return prisma.promoCode.update({
      where: { id },
      data: { isActive },
    });
  },

  async listCustomers(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query, 10, 50);
    const search =
      typeof query.search === "string" ? query.search.trim() : "";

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

    return {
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
    };
  },

  async adjustCustomerCredit(
    actorId: string,
    customerId: string,
    input: AdjustCreditInput
  ) {
    const user = await prisma.user.findUnique({ where: { id: customerId } });
    if (!user) {
      throw new AppError(404, "NOT_FOUND", "Customer not found");
    }

    const nextCredit = Math.max(0, user.storeCreditCents + input.deltaCents);
    const updated = await prisma.user.update({
      where: { id: customerId },
      data: { storeCreditCents: nextCredit },
    });

    await prisma.auditLog.create({
      data: {
        actorId,
        action: "CUSTOMER_CREDIT_ADJUSTED",
        entityType: "User",
        entityId: customerId,
        meta: { deltaCents: input.deltaCents, nextCredit, note: input.note },
      },
    });

    return {
      id: updated.id,
      storeCreditCents: updated.storeCreditCents,
      storeCredit: centsToDollars(updated.storeCreditCents),
    };
  },

  async listTickets(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query, 10, 50);
    const status =
      typeof query.status === "string" && query.status !== "ALL"
        ? (query.status as TicketStatus)
        : undefined;
    const search =
      typeof query.search === "string" ? query.search.trim() : "";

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

    return {
      tickets,
      pagination: buildPaginationMeta(total, page, limit),
    };
  },

  async updateTicket(id: string, input: UpdateTicketInput) {
    const ticket = await prisma.supportTicket.update({
      where: { id },
      data: {
        status: input.status,
        ...(input.adminReply !== undefined
          ? { adminReply: input.adminReply }
          : {}),
      },
    });

    if (input.adminReply) {
      await emailService.sendSupportTicketReplyEmail({
        ticketNumber: ticket.ticketNumber,
        name: ticket.name,
        email: ticket.email,
        topic: ticket.topic,
        status: ticket.status,
        adminReply: input.adminReply,
      });
    }

    return ticket;
  },

  async listWaitlist(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query, 15, 50);
    const search =
      typeof query.search === "string" ? query.search.trim() : "";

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

    return {
      entries,
      pagination: buildPaginationMeta(total, page, limit),
    };
  },

  async updateSettings(actorId: string, input: UpdateSettingsInput) {
    await getOrCreateStoreSettings();
    const updated = await prisma.storeSettings.update({
      where: { id: "default" },
      data: input,
    });

    await prisma.auditLog.create({
      data: {
        actorId,
        action: "STORE_SETTINGS_UPDATED",
        entityType: "StoreSettings",
        entityId: "default",
        meta: input as object,
      },
    });

    return updated;
  },
};
