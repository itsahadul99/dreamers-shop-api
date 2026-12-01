import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { optionalAuth, requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sizeInputSchema } from "../auth/auth.schema.js";
import { GUEST_CART_COOKIE, cartService } from "./cart.service.js";

export const cartRouter = Router();

const addItemSchema = z
  .object({
    productId: z.string().trim().min(1),
    variantId: z.string().trim().min(1).optional(),
    size: sizeInputSchema.default("M" as never),
    qty: z.number().int().min(1).max(10).default(1),
  })
  .strict();

const updateQtySchema = z
  .object({
    qty: z.number().int().min(0).max(10),
  })
  .strict();

const skuParamSchema = z.object({
  skuId: z.string().trim().min(1),
});

function getGuestToken(req: Request): string | undefined {
  const fromCookie = req.cookies?.[GUEST_CART_COOKIE] as string | undefined;
  const fromHeader = req.header("x-guest-cart-id")?.trim();
  return fromCookie || fromHeader || undefined;
}

function setGuestCartCookie(res: Response, token: string | null) {
  if (!token) return;
  res.cookie(GUEST_CART_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? "none" : "lax",
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

cartRouter.get(
  "/",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const cart = await cartService.getCart({
      userId: req.user?.id,
      guestToken: getGuestToken(req),
    });

    res.status(200).json({
      success: true,
      data: { cart },
    });
  })
);

cartRouter.post(
  "/items",
  optionalAuth,
  validate({ body: addItemSchema }),
  asyncHandler(async (req, res) => {
    const cart = await cartService.addItem(
      {
        userId: req.user?.id,
        guestToken: getGuestToken(req),
      },
      req.body
    );

    if (!req.user && cart.guestToken) {
      setGuestCartCookie(res, cart.guestToken);
    }

    res.status(200).json({
      success: true,
      data: { cart },
    });
  })
);

cartRouter.patch(
  "/items/:skuId",
  optionalAuth,
  validate({ params: skuParamSchema, body: updateQtySchema }),
  asyncHandler(async (req, res) => {
    const cart = await cartService.updateItemQty(
      {
        userId: req.user?.id,
        guestToken: getGuestToken(req),
      },
      req.params.skuId,
      req.body.qty
    );

    res.status(200).json({
      success: true,
      data: { cart },
    });
  })
);

cartRouter.delete(
  "/items/:skuId",
  optionalAuth,
  validate({ params: skuParamSchema }),
  asyncHandler(async (req, res) => {
    const cart = await cartService.removeItem(
      {
        userId: req.user?.id,
        guestToken: getGuestToken(req),
      },
      req.params.skuId
    );

    res.status(200).json({
      success: true,
      data: { cart },
    });
  })
);

cartRouter.delete(
  "/",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const cart = await cartService.clearCart({
      userId: req.user?.id,
      guestToken: getGuestToken(req),
    });

    res.status(200).json({
      success: true,
      data: { cart },
    });
  })
);

cartRouter.post(
  "/merge",
  requireAuth,
  asyncHandler(async (req, res) => {
    const guestToken = getGuestToken(req);
    const cart = await cartService.mergeGuestCart(req.user!.id, guestToken);

    res.clearCookie(GUEST_CART_COOKIE, {
      httpOnly: true,
      secure: env.isProd,
      sameSite: env.isProd ? "none" : "lax",
      path: "/",
    });

    res.status(200).json({
      success: true,
      data: { cart },
    });
  })
);
