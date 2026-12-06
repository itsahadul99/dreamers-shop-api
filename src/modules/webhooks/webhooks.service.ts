import { createHmac, timingSafeEqual } from "node:crypto";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { centsToDollars } from "../../utils/money.js";
import { emailService } from "../email/email.service.js";
import type {
  NylasWebhookPayload,
  StripeWebhookEvent,
  WebhookProcessResult,
} from "./webhooks.types.js";

/**
 * Verifies Stripe-style HMAC-SHA256 webhook signatures (`t=...,v1=...`)
 * using timingSafeEqual against the raw request body.
 */
export function verifyStripeSignature(
  rawBody: Buffer,
  signatureHeader: string,
  secret: string
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const [k, v] = kv.split("=");
      return [k?.trim(), v?.trim()];
    })
  );

  if (!parts.t || !parts.v1) return false;

  // Reject stale webhook timestamps (> 5 minutes) to prevent replay attacks
  const timestampSec = Number(parts.t);
  if (!Number.isFinite(timestampSec)) return false;
  if (Math.abs(Date.now() / 1000 - timestampSec) > 300) return false;

  const signedPayload = `${parts.t}.${rawBody.toString("utf8")}`;
  const expected = createHmac("sha256", secret)
    .update(signedPayload, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "hex");
  const receivedBuf = Buffer.from(parts.v1, "hex");
  if (expectedBuf.length !== receivedBuf.length) return false;

  return timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Verifies Nylas v3 webhook signatures (`x-nylas-signature` HMAC-SHA256 hex digest)
 * using timingSafeEqual against the raw request body.
 */
export function verifyNylasSignature(
  rawBody: Buffer,
  signatureHeader: string,
  secret: string
): boolean {
  const normalizedSig = signatureHeader.trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(normalizedSig)) return false;

  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  const receivedBuf = Buffer.from(normalizedSig, "hex");
  if (expectedBuf.length !== receivedBuf.length) return false;

  return timingSafeEqual(expectedBuf, receivedBuf);
}

export const webhooksService = {
  async handleStripeEvent(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
    event: StripeWebhookEvent
  ): Promise<WebhookProcessResult> {
    if (!env.STRIPE_WEBHOOK_SECRET) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "Stripe webhook secret is not configured yet"
      );
    }

    if (!signatureHeader || !rawBody) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Missing Stripe signature or raw body"
      );
    }

    const valid = verifyStripeSignature(
      rawBody,
      signatureHeader,
      env.STRIPE_WEBHOOK_SECRET
    );
    if (!valid) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Invalid Stripe webhook signature"
      );
    }

    if (!event.id || !event.type) {
      throw new AppError(400, "BAD_REQUEST", "Malformed Stripe event payload");
    }

    const alreadyProcessed = await prisma.webhookEvent.findUnique({
      where: { eventId: event.id },
      select: { id: true },
    });
    if (alreadyProcessed) {
      return { deduplicated: true };
    }

    const paymentIntentId = event.data?.object?.id;
    const orderNumber = event.data?.object?.metadata?.orderNumber;

    const emailNotification = await prisma.$transaction(async (tx) => {
      await tx.webhookEvent.create({
        data: {
          provider: "stripe",
          eventId: event.id!,
          type: event.type!,
          payload: event as object,
        },
      });

      if (!paymentIntentId && !orderNumber) return null;

      const order = await tx.order.findFirst({
        where: paymentIntentId
          ? { paymentProviderId: paymentIntentId }
          : { orderNumber },
        include: { items: true },
      });
      if (!order) return null;

      if (event.type === "payment_intent.succeeded") {
        await tx.order.update({
          where: { id: order.id },
          data: {
            paymentStatus: PaymentStatus.PAID,
            status:
              order.status === OrderStatus.PENDING_PAYMENT
                ? OrderStatus.CONFIRMED
                : order.status,
          },
        });
        return { kind: "confirmed" as const, order };
      }

      if (
        event.type === "payment_intent.payment_failed" ||
        event.type === "payment_intent.canceled"
      ) {
        if (order.status === OrderStatus.PENDING_PAYMENT) {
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
          if (order.userId && order.creditAppliedCents > 0) {
            await tx.user.update({
              where: { id: order.userId },
              data: {
                storeCreditCents: { increment: order.creditAppliedCents },
              },
            });
          }
          await tx.order.update({
            where: { id: order.id },
            data: {
              paymentStatus: PaymentStatus.FAILED,
              status: OrderStatus.CANCELLED,
              cancelledAt: new Date(),
              cancelReason: `Stripe ${event.type}`,
            },
          });
          return { kind: "cancelled" as const, order };
        }
      }

      return null;
    });

    if (emailNotification?.kind === "confirmed") {
      const { order } = emailNotification;
      await emailService.sendOrderConfirmationEmail({
        orderNumber: order.orderNumber,
        recipientName: order.recipientName,
        recipientEmail: order.recipientEmail,
        totalDisplay: String(centsToDollars(order.totalCents)),
        trackingCode: order.trackingCode,
        shippingAddress: order.shippingAddress,
        items: order.items.map((item) => ({
          name: item.productName,
          colour: item.variantName,
          size: item.size,
          qty: item.qty,
          editionStamp: item.editionStamp,
        })),
      });
    } else if (emailNotification?.kind === "cancelled") {
      const { order } = emailNotification;
      await emailService.sendOrderStatusUpdateEmail({
        orderNumber: order.orderNumber,
        recipientName: order.recipientName,
        recipientEmail: order.recipientEmail,
        statusLabel: "Cancelled",
        trackingCode: order.trackingCode,
        note: `Payment ${event.type}`,
      });
    }

    return { received: true };
  },

  async handleNylasEvent(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
    payload: NylasWebhookPayload
  ): Promise<WebhookProcessResult> {
    if (!env.NYLAS_WEBHOOK_SECRET) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "Nylas webhook secret is not configured yet"
      );
    }

    if (!signatureHeader || !rawBody) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Missing Nylas signature or raw body"
      );
    }

    const valid = verifyNylasSignature(
      rawBody,
      signatureHeader,
      env.NYLAS_WEBHOOK_SECRET
    );
    if (!valid) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Invalid Nylas webhook signature"
      );
    }

    if (!payload.id || !payload.type) {
      throw new AppError(400, "BAD_REQUEST", "Malformed Nylas webhook payload");
    }

    const alreadyProcessed = await prisma.webhookEvent.findUnique({
      where: { eventId: payload.id },
      select: { id: true },
    });
    if (alreadyProcessed) {
      return { deduplicated: true };
    }

    await prisma.webhookEvent.create({
      data: {
        provider: "nylas",
        eventId: payload.id,
        type: payload.type,
        payload: payload as object,
      },
    });

    logger.info(
      {
        eventId: payload.id,
        type: payload.type,
        grantId: payload.data?.grant_id,
      },
      "Processed Nylas webhook event"
    );

    return { received: true, type: payload.type };
  },
};
