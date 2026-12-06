import type { Request, Response } from "express";
import { healthService } from "./health.service.js";

export const healthController = {
  async liveness(_req: Request, res: Response): Promise<void> {
    res.status(200).json({
      success: true,
      data: healthService.getLiveness(),
    });
  },

  async readiness(_req: Request, res: Response): Promise<void> {
    const readiness = await healthService.checkReadiness();
    if (!readiness) {
      res.status(503).json({
        success: false,
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Database connection is not ready",
        },
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: readiness,
    });
  },
};
