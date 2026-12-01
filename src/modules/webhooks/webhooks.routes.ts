import { createHmac, timingSafeEqual } from "node:crypto";
import { Router, type Request } from "express";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const webhooksRouter = Router();

/**
 * Verifies Stripe-style HMAC-SHA256 webhook signatures (`t=...,v1=...`)
 * using timingSafeEqual against the raw request body.
 */
function verifyStripeSignature(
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
 * POST /api/v1/webhooks/stripe
 * Idempotent raw-body verified webhook handler for payment confirmation & failure stock release.
 */
webhooksRouter.post(
  "/stripe",
  asyncHandler(async (req: Request & { rawBody?: Buffer }, res) => {
    if (!env.STRIPE_WEBHOOK_SECRET) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "Stripe webhook secret is not configured yet"
      );
    }

    const sig = req.header("stripe-signature");
    if (!sig || !req.rawBody) {
      throw new AppError(400, "BAD_REQUEST", "Missing Stripe signature or raw body");
    }

    const valid = verifyStripeSignature(
      req.rawBody,
      sig,
      env.STRIPE_WEBHOOK_SECRET
    );
    if (!valid) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid Stripe webhook signature");
    }

    const event = req.body as {
      id?: string;
      type?: string;
      data?: { object?: { id?: string; metadata?: { orderNumber?: string } } };
    };

    if (!event.id || !event.type) {
      throw new AppError(400, "BAD_REQUEST", "Malformed Stripe event payload");
    }

    // Deduplicate webhook events (Stripe guarantees at-least-once delivery)
    const alreadyProcessed = await prisma.webhookEvent.findUnique({
      where: { eventId: event.id },
      select: { id: true },
    });
    if (alreadyProcessed) {
      res.status(200).json({ success: true, data: { deduplicated: true } });
      return;
    }

    const paymentIntentId = event.data?.object?.id;
    const orderNumber = event.data?.object?.metadata?.orderNumber;

    await prisma.$transaction(async (tx) => {
      await tx.webhookEvent.create({
        data: {
          provider: "stripe",
          eventId: event.id!,
          type: event.type!,
          payload: event as object,
        },
      });

      if (!paymentIntentId && !orderNumber) return;

      const order = await tx.order.findFirst({
        where: paymentIntentId
          ? { paymentProviderId: paymentIntentId }
          : { orderNumber },
        include: { items: true },
      });
      if (!order) return;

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
      } else if (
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
              data: { storeCreditCents: { increment: order.creditAppliedCents } },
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
        }
      }
    });

    res.status(200).json({ success: true, data: { received: true } });
  })
);
