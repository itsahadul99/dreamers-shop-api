import type { Request, Response } from "express";
import { settingsService } from "./settings.service.js";

export const settingsController = {
  async getSettings(_req: Request, res: Response): Promise<void> {
    const settings = await settingsService.getPublicSettings();
    res.status(200).json({
      success: true,
      data: { settings },
    });
  },
};
