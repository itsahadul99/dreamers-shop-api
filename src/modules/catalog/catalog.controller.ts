import type { Request, Response } from "express";
import type { ProductFilterQuery } from "./catalog.types.js";
import { catalogService } from "./catalog.service.js";

export const catalogController = {
  async getRack(_req: Request, res: Response): Promise<void> {
    const items = await catalogService.getRackItems();
    res.status(200).json({
      success: true,
      data: { items },
    });
  },

  async listProducts(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as ProductFilterQuery;
    const data = await catalogService.listProducts(query);
    res.status(200).json({
      success: true,
      data,
    });
  },

  async getProduct(req: Request, res: Response): Promise<void> {
    const data = await catalogService.getProductById(req.params.id);
    res.status(200).json({
      success: true,
      data,
    });
  },

  async createReview(req: Request, res: Response): Promise<void> {
    const review = await catalogService.createReview(
      req.user!.id,
      req.params.id,
      req.body
    );
    res.status(201).json({
      success: true,
      data: { review },
    });
  },

  async getLookbook(_req: Request, res: Response): Promise<void> {
    const shots = await catalogService.getLookbookShots();
    res.status(200).json({
      success: true,
      data: { shots },
    });
  },

  async getReviews(_req: Request, res: Response): Promise<void> {
    const reviews = await catalogService.getRecentReviews();
    res.status(200).json({
      success: true,
      data: { reviews },
    });
  },
};
