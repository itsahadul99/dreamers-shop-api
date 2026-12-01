import { Router } from "express";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const healthRouter = Router();

/**
 * GET /health
 * Lightweight liveness probe for Render/Railway/Fly/Vercel monitors.
 */
healthRouter.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      service: env.APP_NAME,
      status: "ok",
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

/**
 * GET /ready
 * Readiness probe verifying live PostgreSQL connectivity.
 */
healthRouter.get(
  "/ready",
  asyncHandler(async (_req, res) => {
    const start = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        success: true,
        data: {
          status: "ready",
          database: "connected",
          latencyMs: Date.now() - start,
          timestamp: new Date().toISOString(),
        },
      });
    } catch {
      res.status(503).json({
        success: false,
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Database connection is not ready",
        },
      });
    }
  })
);
