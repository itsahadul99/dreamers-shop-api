import type { Request, Response } from "express";
import { ordersService } from "./orders.service.js";

export const ordersController = {
  async listOrders(req: Request, res: Response): Promise<void> {
    const orders = await ordersService.listUserOrders(req.user!.id);
    res.status(200).json({
      success: true,
      data: { orders },
    });
  },

  async getOrder(req: Request, res: Response): Promise<void> {
    const guestEmail =
      typeof req.query.email === "string"
        ? req.query.email.trim().toLowerCase()
        : undefined;

    const order = await ordersService.getOrderByNumber(req.params.orderNumber, {
      userId: req.user?.id,
      role: req.user?.role,
      guestEmail,
    });

    res.status(200).json({
      success: true,
      data: { order },
    });
  },

  async cancelOrder(req: Request, res: Response): Promise<void> {
    const order = await ordersService.cancelOrder({
      orderNumber: req.params.orderNumber,
      userId: req.user!.id,
      role: req.user!.role,
      reason: req.body.reason,
    });

    res.status(200).json({
      success: true,
      data: { order },
    });
  },
};
