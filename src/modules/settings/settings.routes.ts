import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { settingsController } from "./settings.controller.js";

export const settingsRouter = Router();

/**
 * GET /api/v1/settings
 * Public store configuration (active currency, exchange rate, shipping thresholds).
 */
settingsRouter.get("/", asyncHandler(settingsController.getSettings));
