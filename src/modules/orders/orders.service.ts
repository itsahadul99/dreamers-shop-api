import { OrderStatus, PaymentStatus, Role } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { serializeOrder } from "../checkout/checkout.service.js";
import { emailService } from "../email/email.service.js";
import type {
  CancelOrderInput,
  OrderViewerIdentity,
} from "./orders.types.js";

export const ordersService = {
  async listUserOrders(userId: string) {
    const orders = await prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    });

    return orders.map(serializeOrder);
  },

  async getOrderByNumber(orderNumber: string, viewer: OrderViewerIdentity) {
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });

    if (!order) {
      throw new AppError(404, "NOT_FOUND", `Order "${orderNumber}" not found`);
    }

    const isOwner = Boolean(viewer.userId && order.userId === viewer.userId);
    const isAdmin = viewer.role === Role.ADMIN;
    const isVerifiedGuest = Boolean(
      viewer.guestEmail &&
        order.recipientEmail.toLowerCase() === viewer.guestEmail.toLowerCase()
    );

    if (!isOwner && !isAdmin && !isVerifiedGuest) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You do not have access to this order"
      );
    }

    return serializeOrder(order);
  },

  async cancelOrder(input: CancelOrderInput) {
    const updated = await prisma.$transaction(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { orderNumber: input.orderNumber },
          include: { items: true },
        });

        if (!order) {
          throw new AppError(
            404,
            "NOT_FOUND",
            `Order "${input.orderNumber}" not found`
          );
        }

        if (order.userId !== input.userId && input.role !== Role.ADMIN) {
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
            cancelReason: input.reason,
          },
          include: { items: true },
        });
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
      note: input.reason,
    });

    return serialized;
  },
};
