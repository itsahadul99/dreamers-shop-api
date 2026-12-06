import type { Request, Response } from "express";
import { promosService } from "./promos.service.js";

export const promosController = {
  async validatePromo(req: Request, res: Response): Promise<void> {
    const data = await promosService.validatePromo(req.body, {
      userId: req.user?.id,
      email: req.user?.email,
    });

    res.status(200).json({
      success: true,
      data,
    });
  },
};
