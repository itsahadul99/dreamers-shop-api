import type { Request, Response } from "express";
import { wishlistService } from "./wishlist.service.js";

export const wishlistController = {
  async list(req: Request, res: Response): Promise<void> {
    const data = await wishlistService.listWishlist(req.user!.id);
    res.status(200).json({
      success: true,
      data,
    });
  },

  async toggle(req: Request, res: Response): Promise<void> {
    const result = await wishlistService.toggleWishlist(
      req.user!.id,
      req.params.productId
    );
    res.status(result.saved ? 201 : 200).json({
      success: true,
      data: result,
    });
  },

  async add(req: Request, res: Response): Promise<void> {
    const result = await wishlistService.saveToWishlist(
      req.user!.id,
      req.params.productId
    );
    res.status(201).json({
      success: true,
      data: result,
    });
  },

  async remove(req: Request, res: Response): Promise<void> {
    const result = await wishlistService.removeFromWishlist(
      req.user!.id,
      req.params.productId
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  },
};
