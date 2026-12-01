import { Router } from "express";
import { OrderStatus, PaymentStatus, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { optionalAuth, requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/appError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { serializeOrder } from "../checkout/checkout.service.js";

export const ordersRouter = Router();

const orderNumberParam = z.object({
  orderNumber: z.string().trim().min(4),
});

const cancelBody = z
  .object({
    reason: z.string().trim().max(240).optional().default("Cancelled by customer"),
  })
  .strict();

/**
 * GET /api/v1/orders
 * Authenticated member's full order history.
 */
ordersRouter.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const orders = await prisma.order.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    });

    res.status(200).json({
      success: true,
      data: {
        orders: orders.map(serializeOrder),
      },
    });
  })
);

/**
 * GET /api/v1/orders/:orderNumber
 * Owner, Admin, or Guest with matching ?email=... can view order details.
 */
ordersRouter.get(
  "/:orderNumber",
  optionalAuth,
  validate({ params: orderNumberParam }),
  asyncHandler(async (req, res) => {
    const { orderNumber } = req.params;
    const guestEmail =
      typeof req.query.email === "string"
        ? req.query.email.trim().toLowerCase()
        : undefined;

    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });

    if (!order) {
      throw new AppError(404, "NOT_FOUND", `Order "${orderNumber}" not found`);
    }

    const isOwner = req.user && order.userId === req.user.id;
    const isAdmin = req.user && req.user.role === Role.ADMIN;
    const isVerifiedGuest =
      guestEmail && order.recipientEmail.toLowerCase() === guestEmail;

    if (!isOwner && !isAdmin && !isVerifiedGuest) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You do not have access to this order"
      );
    }

    res.status(200).json({
      success: true,
      data: { order: serializeOrder(order) },
    });
  })
);

/**
 * POST /api/v1/orders/:orderNumber/cancel
 * Only allowed before hand-numbering begins (PENDING_PAYMENT or CONFIRMED).
 * Atomically restores SKU stock, editionClaimed, and applied store credit.
 */
ordersRouter.post(
  "/:orderNumber/cancel",
  requireAuth,
  validate({ params: orderNumberParam, body: cancelBody }),
  asyncHandler(async (req, res) => {
    const { orderNumber } = req.params;
    const userId = req.user!.id;

    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { orderNumber },
        include: { items: true },
      });

      if (!order) {
        throw new AppError(404, "NOT_FOUND", `Order "${orderNumber}" not found`);
      }

      if (order.userId !== userId && req.user!.role !== Role.ADMIN) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "You cannot cancel someone else's order"
        );
      }

      const cancellableStatuses: OrderStatus[] = [
        OrderStatus.PENDING_PAYMENT,
        OrderStatus.CONFIRMED,
      ];

      if (!cancellableStatuses.includes(order.status)) {
        throw new AppError(
          409,
          "INVALID_STATE_TRANSITION",
          `Order ${order.orderNumber} is already "${order.status}" and can no longer be cancelled`
        );
      }

      // Restore SKU stock & editionClaimed
      for (const item of order.items) {
        await tx.productSku.update({
          where: { id: item.skuId },
          data: { stock: { increment: item.qty } },
        });
        await tx.product.updateMany({
          where: { id: item.productId, editionClaimed: { gte: item.qty } },
          data: { editionClaimed: { decrement: item.qty } },
        });
      }

      // Refund debited store credit
      if (order.userId && order.creditAppliedCents > 0) {
        await tx.user.update({
          where: { id: order.userId },
          data: {
            storeCreditCents: { increment: order.creditAppliedCents },
          },
        });
      }

      return tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          paymentStatus:
            order.paymentStatus === PaymentStatus.PAID
              ? PaymentStatus.REFUNDED
              : PaymentStatus.FAILED,
          cancelledAt: new Date(),
          cancelReason: req.body.reason,
        },
        include: { items: true },
      });
    }, { maxWait: 10_000, timeout: 20_000 });

    res.status(200).json({
      success: true,
      data: { order: serializeOrder(updated) },
    });
  })
);
