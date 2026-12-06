import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { healthController } from "./health.controller.js";

export const healthRouter = Router();

/**
 * GET /health
 * Lightweight liveness probe for Render/Railway/Fly/Vercel monitors.
 */
healthRouter.get("/health", asyncHandler(healthController.liveness));

/**
 * GET /ready
 * Readiness probe verifying live PostgreSQL connectivity.
 */
healthRouter.get("/ready", asyncHandler(healthController.readiness));
