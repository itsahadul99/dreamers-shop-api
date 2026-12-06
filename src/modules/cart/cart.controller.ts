import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { GUEST_CART_COOKIE, cartService } from "./cart.service.js";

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

export const cartController = {
  async getCart(req: Request, res: Response): Promise<void> {
    const cart = await cartService.getCart({
      userId: req.user?.id,
      guestToken: getGuestToken(req),
    });

    res.status(200).json({
      success: true,
      data: { cart },
    });
  },

  async addItem(req: Request, res: Response): Promise<void> {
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
  },

  async updateItemQty(req: Request, res: Response): Promise<void> {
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
  },

  async removeItem(req: Request, res: Response): Promise<void> {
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
  },

  async clearCart(req: Request, res: Response): Promise<void> {
    const cart = await cartService.clearCart({
      userId: req.user?.id,
      guestToken: getGuestToken(req),
    });

    res.status(200).json({
      success: true,
      data: { cart },
    });
  },

  async mergeGuestCart(req: Request, res: Response): Promise<void> {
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
  },
};
