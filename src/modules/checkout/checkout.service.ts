import { createHash, randomInt } from "node:crypto";
import {
  DeliveryZone,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingMethod,
  Size,
} from "@prisma/client";
import { logger } from "../../config/logger.js";
import { prisma } from "../../config/prisma.js";
import { getOrCreateStoreSettings } from "../settings/settings.service.js";
import { computeDeliveryCharge } from "./delivery.js";
import { AppError } from "../../utils/appError.js";
import { centsToDollars, formatEditionStamp } from "../../utils/money.js";
import { formatSizeOut } from "../auth/auth.service.js";
import { calculateFitStudioBundleDiscount } from "../cart/cart.service.js";
import { emailService } from "../email/email.service.js";
import { evaluatePromoCode } from "../promos/promos.service.js";
import type {
  CheckoutItemInput,
  CheckoutQuoteInput,
  PlaceOrderInput,
  SerializedOrderDto,
} from "./checkout.types.js";

export type { CheckoutItemInput, CheckoutQuoteInput, PlaceOrderInput, SerializedOrderDto };

function hashPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function orderPrefix(appName?: string): string {
  const cleaned = (appName ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  return cleaned ? cleaned.slice(0, 3) : "DRM";
}

/** Unique per-brand order number; checks the DB so a collision never aborts checkout. */
async function generateUniqueOrderNumber(appName?: string): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = orderPrefix(appName);
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = `${prefix}-${year}-${randomInt(100000, 999999)}`;
    const taken = await prisma.order.findUnique({
      where: { orderNumber: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
  }
  throw new AppError(503, "SERVICE_UNAVAILABLE", "Could not allocate an order number, please retry");
}

function generateTrackingCode(orderNumSuffix: string, prefix: string): string {
  return `TRK-${randomInt(1000, 9999)}-${orderNumSuffix}-${prefix}`;
}

export function serializeOrder(order: {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentSummary: string;
  shippingMethod: ShippingMethod;
  deliveryZone: DeliveryZone | null;
  shippingAddress: string;
  recipientName: string;
  recipientEmail: string;
  trackingCode: string;
  subtotalCents: number;
  bundleDiscountCents: number;
  promoDiscountCents: number;
  creditAppliedCents: number;
  shippingCostCents: number;
  totalCents: number;
  createdAt: Date;
  items: Array<{
    productId: string;
    variantId: string;
    skuId: string;
    productName: string;
    variantName: string;
    size: Size;
    image: string;
    tint: string;
    unitPriceCents: number;
    qty: number;
    editionStamp: string;
  }>;
}) {
  const statusDisplay: Record<OrderStatus, string> = {
    [OrderStatus.PENDING_PAYMENT]: "Pending Payment",
    [OrderStatus.CONFIRMED]: "Confirmed",
    [OrderStatus.HAND_NUMBERED]: "Hand-Numbered",
    [OrderStatus.DISPATCHED]: "Dispatched",
    [OrderStatus.DELIVERED]: "Delivered",
    [OrderStatus.CANCELLED]: "Cancelled",
    [OrderStatus.REFUNDED]: "Refunded",
  };

  return {
    id: order.orderNumber,
    internalId: order.id,
    date: order.createdAt.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    }),
    createdAt: order.createdAt.toISOString(),
    status: statusDisplay[order.status],
    statusCode: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    paymentSummary: order.paymentSummary,
    shippingMethod:
      order.deliveryZone === DeliveryZone.INSIDE_DHAKA
        ? "Inside Dhaka Delivery"
        : order.deliveryZone === DeliveryZone.OUTSIDE_DHAKA
        ? "Outside Dhaka Delivery"
        : order.shippingMethod === ShippingMethod.EXPRESS
        ? "Express Air Priority (2–3 Days)"
        : "Standard Tracked",
    deliveryZone: order.deliveryZone,
    shippingAddress: order.shippingAddress,
    recipientName: order.recipientName,
    recipientEmail: order.recipientEmail,
    trackingCode: order.trackingCode,
    subtotalCents: order.subtotalCents,
    subtotal: centsToDollars(order.subtotalCents),
    bundleDiscountCents: order.bundleDiscountCents,
    promoDiscountCents: order.promoDiscountCents,
    creditAppliedCents: order.creditAppliedCents,
    discountCents:
      order.bundleDiscountCents +
      order.promoDiscountCents +
      order.creditAppliedCents,
    discount: centsToDollars(
      order.bundleDiscountCents +
        order.promoDiscountCents +
        order.creditAppliedCents
    ),
    shippingCostCents: order.shippingCostCents,
    shippingCost: centsToDollars(order.shippingCostCents),
    totalCents: order.totalCents,
    total: centsToDollars(order.totalCents),
    items: order.items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      skuId: item.skuId,
      name: item.productName,
      colour: item.variantName,
      size: formatSizeOut(item.size),
      priceCents: item.unitPriceCents,
      price: centsToDollars(item.unitPriceCents),
      qty: item.qty,
      image: item.image,
      tint: item.tint,
      editionStamp: item.editionStamp,
    })),
  };
}

async function resolveLineItems(
  identity: { userId?: string; guestToken?: string },
  explicitItems?: CheckoutItemInput[]
) {
  // Prefer explicit items if passed, otherwise pull from persistent Cart
  if (explicitItems && explicitItems.length > 0) {
    const resolved = [];
    for (const reqItem of explicitItems) {
      const product = await prisma.product.findFirst({
        where: { id: reqItem.productId, isActive: true },
        include: {
          variants: { orderBy: { sortOrder: "asc" }, include: { skus: true } },
        },
      });
      if (!product) {
        throw new AppError(
          404,
          "NOT_FOUND",
          `Product "${reqItem.productId}" not found`
        );
      }
      const variant = reqItem.variantId
        ? product.variants.find((v) => v.id === reqItem.variantId)
        : product.variants[0];
      if (!variant) {
        throw new AppError(404, "NOT_FOUND", "Variant not found");
      }
      const sku = variant.skus.find((s) => s.size === reqItem.size);
      if (!sku) {
        throw new AppError(404, "NOT_FOUND", "Size SKU not found");
      }
      resolved.push({ product, variant, sku, qty: reqItem.qty });
    }
    return { items: resolved, cartId: null as string | null };
  }

  const cart = identity.userId
    ? await prisma.cart.findUnique({
        where: { userId: identity.userId },
        include: {
          items: {
            include: {
              sku: { include: { variant: { include: { product: true } } } },
            },
          },
        },
      })
    : identity.guestToken
    ? await prisma.cart.findUnique({
        where: { guestToken: identity.guestToken },
        include: {
          items: {
            include: {
              sku: { include: { variant: { include: { product: true } } } },
            },
          },
        },
      })
    : null;

  if (!cart || cart.items.length === 0) {
    throw new AppError(400, "BAD_REQUEST", "Your bag is empty");
  }

  return {
    cartId: cart.id,
    items: cart.items.map((ci) => ({
      product: ci.sku.variant.product,
      variant: ci.sku.variant,
      sku: ci.sku,
      qty: ci.qty,
    })),
  };
}

export const checkoutService = {
  async getQuote(
    identity: { userId?: string; guestToken?: string },
    input: CheckoutQuoteInput
  ) {
    const { items } = await resolveLineItems(identity, input.items);

    const subtotalCents = items.reduce(
      (sum, i) => sum + i.product.priceCents * i.qty,
      0
    );

    const { pairsCount, bundleDiscountCents } =
      calculateFitStudioBundleDiscount(
        items.map((i) => ({
          category: i.product.category,
          unitPriceCents: i.product.priceCents,
          qty: i.qty,
        }))
      );

    let promoDiscountCents = 0;
    let promoFreeShip = false;
    let promoApplied: string | null = null;

    if (input.promoCode) {
      const evalResult = await evaluatePromoCode(
        prisma,
        input.promoCode,
        subtotalCents - bundleDiscountCents,
        { userId: identity.userId, email: input.email }
      );
      promoDiscountCents = evalResult.discountCents;
      promoFreeShip = evalResult.freeShipping;
      promoApplied = evalResult.promo.code;
    }

    let creditAppliedCents = 0;
    if (input.applyStoreCredit && identity.userId) {
      const user = await prisma.user.findUnique({
        where: { id: identity.userId },
        select: { storeCreditCents: true },
      });
      const remainingAfterDiscounts = Math.max(
        0,
        subtotalCents - bundleDiscountCents - promoDiscountCents
      );
      creditAppliedCents = Math.min(
        user?.storeCreditCents ?? 0,
        remainingAfterDiscounts
      );
    }

    const delivery = computeDeliveryCharge(
      input.deliveryZone,
      undefined,
      await getOrCreateStoreSettings()
    );
    const shippingCostCents = promoFreeShip ? 0 : delivery.cents;

    const totalCents = Math.max(
      0,
      subtotalCents -
        bundleDiscountCents -
        promoDiscountCents -
        creditAppliedCents +
        shippingCostCents
    );

    return {
      subtotalCents,
      subtotal: centsToDollars(subtotalCents),
      bundlePairs: pairsCount,
      bundleDiscountCents,
      promoApplied,
      promoDiscountCents,
      creditAppliedCents,
      deliveryZone: delivery.zone,
      shippingCostCents,
      shippingCost: centsToDollars(shippingCostCents),
      totalCents,
      total: centsToDollars(totalCents),
    };
  },

  /**
   * Atomic, concurrency-safe & idempotent checkout:
   * - Replays cached order on identical Idempotency-Key
   * - Conditional stock decrement prevents overselling on simultaneous drops
   * - Sequential atomic editionClaimed increment guarantees unique #019/120 stamps
   * - Conditional store credit debit prevents double-spending member credit
   */
  async placeOrder(
    identity: { userId?: string; guestToken?: string },
    input: PlaceOrderInput,
    idempotencyKey?: string,
    appName?: string
  ) {
    // Only Cash on Delivery is live. Reject others instead of faking a "paid" order.
    if (input.paymentMethod !== PaymentMethod.COD) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Only Cash on Delivery is available right now"
      );
    }

    const scope = `checkout:${identity.userId ?? identity.guestToken ?? "anon"}`;
    const reqHash = hashPayload(input);

    // 1. Idempotency check
    if (idempotencyKey) {
      const existingKey = await prisma.idempotencyKey.findUnique({
        where: { key: idempotencyKey },
      });
      if (existingKey && existingKey.expiresAt > new Date()) {
        if (existingKey.requestHash !== reqHash) {
          throw new AppError(
            422,
            "IDEMPOTENCY_CONFLICT",
            "Idempotency-Key was already used with a different checkout payload"
          );
        }
        return {
          order: existingKey.responseBody as ReturnType<typeof serializeOrder>,
          idempotentReplay: true,
        };
      }
    }

    const { items, cartId } = await resolveLineItems(identity, input.items);
    const deliverySettings = await getOrCreateStoreSettings();
    const orderNumber = await generateUniqueOrderNumber(appName);
    const trackingCode = generateTrackingCode(
      orderNumber.slice(-4),
      orderPrefix(appName)
    );

    const createdOrder = await prisma.$transaction(async (tx) => {
      const subtotalCents = items.reduce(
        (sum, i) => sum + i.product.priceCents * i.qty,
        0
      );

      const { bundleDiscountCents } = calculateFitStudioBundleDiscount(
        items.map((i) => ({
          category: i.product.category,
          unitPriceCents: i.product.priceCents,
          qty: i.qty,
        }))
      );

      // 2. Validate & lock Promo inside transaction
      let promoId: string | null = null;
      let promoDiscountCents = 0;
      let promoFreeShip = false;

      if (input.promoCode) {
        const promoEval = await evaluatePromoCode(
          tx,
          input.promoCode,
          subtotalCents - bundleDiscountCents,
          { userId: identity.userId, email: input.recipientEmail }
        );
        promoId = promoEval.promo.id;
        promoDiscountCents = promoEval.discountCents;
        promoFreeShip = promoEval.freeShipping;

        // Atomic promo usage increment respecting maxUses
        if (promoEval.promo.maxUses !== null) {
          const promoUpdated = await tx.promoCode.updateMany({
            where: {
              id: promoId,
              usedCount: { lt: promoEval.promo.maxUses },
            },
            data: { usedCount: { increment: 1 } },
          });
          if (promoUpdated.count === 0) {
            throw new AppError(
              400,
              "INVALID_PROMO",
              "Promo code just reached its redemption limit"
            );
          }
        } else {
          await tx.promoCode.update({
            where: { id: promoId },
            data: { usedCount: { increment: 1 } },
          });
        }
      }

      // 3. Atomic Store Credit debit
      let creditAppliedCents = 0;
      if (input.applyStoreCredit && identity.userId) {
        const user = await tx.user.findUnique({
          where: { id: identity.userId },
          select: { storeCreditCents: true },
        });
        const maxApplicable = Math.max(
          0,
          subtotalCents - bundleDiscountCents - promoDiscountCents
        );
        creditAppliedCents = Math.min(
          user?.storeCreditCents ?? 0,
          maxApplicable
        );

        if (creditAppliedCents > 0) {
          const debited = await tx.user.updateMany({
            where: {
              id: identity.userId,
              storeCreditCents: { gte: creditAppliedCents },
            },
            data: { storeCreditCents: { decrement: creditAppliedCents } },
          });
          if (debited.count === 0) {
            throw new AppError(
              409,
              "INSUFFICIENT_CREDIT",
              "Store credit balance changed. Please refresh and try again."
            );
          }
        }
      }

      // 4. Atomic Stock Decrement + Sequential Unique Edition Stamping
      const orderItemsData = [];
      for (const line of items) {
        const decremented = await tx.productSku.updateMany({
          where: {
            id: line.sku.id,
            stock: { gte: line.qty },
          },
          data: {
            stock: { decrement: line.qty },
          },
        });

        if (decremented.count === 0) {
          throw new AppError(
            409,
            "OUT_OF_STOCK",
            `${line.product.name} (${line.variant.name}, ${formatSizeOut(
              line.sku.size
            )}) does not have enough stock remaining`,
            { skuId: line.sku.id }
          );
        }

        // Atomically claim unique edition serial numbers
        const updatedProduct = await tx.product.update({
          where: { id: line.product.id },
          data: { editionClaimed: { increment: line.qty } },
          select: { editionClaimed: true, editionTotal: true },
        });

        const firstSerial = Math.max(
          1,
          updatedProduct.editionClaimed - line.qty + 1
        );
        const editionStamp = formatEditionStamp(
          firstSerial,
          updatedProduct.editionTotal
        );

        orderItemsData.push({
          productId: line.product.id,
          variantId: line.variant.id,
          skuId: line.sku.id,
          productName: line.product.name,
          variantName: line.variant.name,
          size: line.sku.size,
          image: line.variant.image,
          tint: line.product.tint,
          unitPriceCents: line.product.priceCents,
          qty: line.qty,
          editionStamp,
        });
      }

      const delivery = computeDeliveryCharge(
        input.deliveryZone,
        input.shippingAddress,
        deliverySettings
      );
      const shippingCostCents = promoFreeShip ? 0 : delivery.cents;

      const totalCents = Math.max(
        0,
        subtotalCents -
          bundleDiscountCents -
          promoDiscountCents -
          creditAppliedCents +
          shippingCostCents
      );

      const paymentSummary =
        input.paymentMethod === PaymentMethod.CARD
          ? `Card ending in ${input.cardLast4 || "4242"}`
          : input.paymentMethod === PaymentMethod.WALLET
          ? "Apple Pay / Express Wallet"
          : "Cash on Delivery";

      const isCod = input.paymentMethod === PaymentMethod.COD;

      const order = await tx.order.create({
        data: {
          orderNumber,
          userId: identity.userId ?? null,
          recipientName: input.recipientName,
          recipientEmail: input.recipientEmail.toLowerCase(),
          recipientPhone: input.recipientPhone ?? "",
          shippingAddress: input.shippingAddress,
          shippingMethod: input.shippingMethod,
          deliveryZone: delivery.zone,
          paymentMethod: input.paymentMethod,
          paymentStatus: isCod ? PaymentStatus.PENDING : PaymentStatus.PAID,
          paymentSummary,
          status: OrderStatus.CONFIRMED,
          trackingCode,
          subtotalCents,
          bundleDiscountCents,
          promoDiscountCents,
          creditAppliedCents,
          shippingCostCents,
          totalCents,
          promoCodeId: promoId,
          items: {
            create: orderItemsData,
          },
        },
        include: { items: true },
      });

      if (promoId) {
        await tx.promoRedemption.create({
          data: {
            promoId,
            userId: identity.userId ?? null,
            guestEmail: identity.userId
              ? null
              : input.recipientEmail.toLowerCase(),
            orderId: order.id,
          },
        });
      }

      // Clear user/guest persistent cart after successful order
      if (cartId) {
        await tx.cartItem.deleteMany({ where: { cartId } });
      }

      const serialized = serializeOrder(order);

      if (idempotencyKey) {
        await tx.idempotencyKey.upsert({
          where: { key: idempotencyKey },
          update: {
            requestHash: reqHash,
            statusCode: 201,
            responseBody: serialized,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
          create: {
            key: idempotencyKey,
            scope,
            requestHash: reqHash,
            statusCode: 201,
            responseBody: serialized,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
      }

      return serialized;
    }, { maxWait: 10_000, timeout: 20_000 });

    // The order is already committed: an email failure must not fail checkout.
    try {
      await emailService.sendOrderConfirmationEmail({
        orderNumber: createdOrder.id,
        recipientName: createdOrder.recipientName,
        recipientEmail: createdOrder.recipientEmail,
        totalDisplay: String(createdOrder.total),
        trackingCode: createdOrder.trackingCode,
        shippingAddress: createdOrder.shippingAddress,
        items: createdOrder.items.map((item) => ({
          name: item.name,
          colour: item.colour,
          size: item.size,
          qty: item.qty,
          editionStamp: item.editionStamp,
        })),
      });
    } catch (err) {
      logger.error({ err, orderNumber: createdOrder.id }, "Order confirmation email failed");
    }

    return {
      order: createdOrder,
      idempotentReplay: false,
    };
  },
};
