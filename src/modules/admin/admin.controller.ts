import type { Request, Response } from "express";
import { adminService } from "./admin.service.js";

export const adminController = {
  async listReviews(_req: Request, res: Response): Promise<void> {
    const reviews = await adminService.listReviews();
    res.status(200).json({ success: true, data: { reviews } });
  },

  async deleteReview(req: Request, res: Response): Promise<void> {
    const data = await adminService.deleteReview(req.params.id);
    res.status(200).json({ success: true, data });
  },

  async getOverview(_req: Request, res: Response): Promise<void> {
    const data = await adminService.getOverview();
    res.status(200).json({
      success: true,
      data,
    });
  },

  async listOrders(req: Request, res: Response): Promise<void> {
    const data = await adminService.listOrders(
      req.query as Record<string, unknown>
    );
    res.status(200).json({
      success: true,
      data,
    });
  },

  async getOrder(req: Request, res: Response): Promise<void> {
    const order = await adminService.getOrder(req.params.orderNumber);
    res.status(200).json({
      success: true,
      data: { order },
    });
  },

  async updateOrderStatus(req: Request, res: Response): Promise<void> {
    const order = await adminService.updateOrderStatus(
      req.user!.id,
      req.params.orderNumber,
      req.body
    );
    res.status(200).json({
      success: true,
      data: { order },
    });
  },

  async cancelOrder(req: Request, res: Response): Promise<void> {
    const order = await adminService.cancelOrder(
      req.user!.id,
      req.params.orderNumber,
      req.body.reason
    );
    res.status(200).json({
      success: true,
      data: { order },
    });
  },

  async listProducts(req: Request, res: Response): Promise<void> {
    const data = await adminService.listProducts(
      req.query as Record<string, unknown>
    );
    res.status(200).json({
      success: true,
      data,
    });
  },

  async createProduct(req: Request, res: Response): Promise<void> {
    const product = await adminService.createProduct(req.user!.id, req.body);
    res.status(201).json({
      success: true,
      data: { product },
    });
  },

  async updateProduct(req: Request, res: Response): Promise<void> {
    const product = await adminService.updateProduct(
      req.user!.id,
      req.params.id,
      req.body
    );
    res.status(200).json({
      success: true,
      data: { product },
    });
  },

  async createVariant(req: Request, res: Response): Promise<void> {
    const variant = await adminService.createVariant(
      req.user!.id,
      req.params.id,
      req.body
    );
    res.status(201).json({
      success: true,
      data: { variant },
    });
  },

  async updateSkuStock(req: Request, res: Response): Promise<void> {
    const sku = await adminService.updateSkuStock(
      req.user!.id,
      req.params.skuId,
      req.body
    );
    res.status(200).json({
      success: true,
      data: { sku },
    });
  },

  async listPromos(req: Request, res: Response): Promise<void> {
    const data = await adminService.listPromos(
      req.query as Record<string, unknown>
    );
    res.status(200).json({
      success: true,
      data,
    });
  },

  async createPromo(req: Request, res: Response): Promise<void> {
    const promo = await adminService.createPromo(req.body);
    res.status(201).json({
      success: true,
      data: { promo },
    });
  },

  async togglePromo(req: Request, res: Response): Promise<void> {
    const promo = await adminService.togglePromo(
      req.params.id,
      req.body.isActive
    );
    res.status(200).json({
      success: true,
      data: { promo },
    });
  },

  async listCustomers(req: Request, res: Response): Promise<void> {
    const data = await adminService.listCustomers(
      req.query as Record<string, unknown>
    );
    res.status(200).json({
      success: true,
      data,
    });
  },

  async adjustCustomerCredit(req: Request, res: Response): Promise<void> {
    const data = await adminService.adjustCustomerCredit(
      req.user!.id,
      req.params.id,
      req.body
    );
    res.status(200).json({
      success: true,
      data,
    });
  },

  async listTickets(req: Request, res: Response): Promise<void> {
    const data = await adminService.listTickets(
      req.query as Record<string, unknown>
    );
    res.status(200).json({
      success: true,
      data,
    });
  },

  async updateTicket(req: Request, res: Response): Promise<void> {
    const ticket = await adminService.updateTicket(req.params.id, req.body);
    res.status(200).json({
      success: true,
      data: { ticket },
    });
  },

  async listWaitlist(req: Request, res: Response): Promise<void> {
    const data = await adminService.listWaitlist(
      req.query as Record<string, unknown>
    );
    res.status(200).json({
      success: true,
      data,
    });
  },

  async updateSettings(req: Request, res: Response): Promise<void> {
    const settings = await adminService.updateSettings(req.user!.id, req.body);
    res.status(200).json({
      success: true,
      data: { settings },
    });
  },
};
