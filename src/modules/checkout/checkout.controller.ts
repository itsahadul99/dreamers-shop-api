import type { Request, Response } from "express";
import { GUEST_CART_COOKIE } from "../cart/cart.service.js";
import { checkoutService } from "./checkout.service.js";

function getGuestToken(req: Request): string | undefined {
  return (
    (req.cookies?.[GUEST_CART_COOKIE] as string | undefined) ||
    req.header("x-guest-cart-id")?.trim() ||
    undefined
  );
}

export const checkoutController = {
  async getQuote(req: Request, res: Response): Promise<void> {
    const quote = await checkoutService.getQuote(
      { userId: req.user?.id, guestToken: getGuestToken(req) },
      req.body
    );

    res.status(200).json({
      success: true,
      data: { quote },
    });
  },

  async placeOrder(req: Request, res: Response): Promise<void> {
    const idempotencyKey = req.header("idempotency-key")?.trim() || undefined;
    const result = await checkoutService.placeOrder(
      { userId: req.user?.id, guestToken: getGuestToken(req) },
      req.body,
      idempotencyKey,
      req.brand?.appName
    );

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      data: {
        order: result.order,
        idempotentReplay: result.idempotentReplay,
      },
    });
  },
};
