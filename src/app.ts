import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import { corsOptions } from "./config/cors.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { globalLimiter } from "./middleware/rateLimit.js";
import { notFoundHandler } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { healthRouter } from "./modules/health/health.routes.js";

export function createApp() {
  const app = express();

  // Trust reverse proxy headers (Render / Railway / Fly / Cloudflare) for accurate rate-limit IPs & Secure cookies
  app.set("trust proxy", 1);

  // Request correlation ID
  app.use(requestIdMiddleware);

  // Structured HTTP request logs (disabled during unit/integration tests)
  if (!env.isTest) {
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => (req as express.Request).requestId,
        customSuccessMessage: (req, res) =>
          `${req.method} ${req.url} -> ${res.statusCode}`,
      })
    );
  }

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  // CORS (allows all localhost ports + dreamersshop.vercel.app + CORS_ORIGINS)
  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));

  // Compression
  app.use(compression());

  // Signed & regular cookies (HTTP-only refresh tokens & guest cart sessions)
  app.use(cookieParser(env.COOKIE_SECRET));

  // Preserve raw body for webhook signature verification (Phase 5 Stripe webhooks)
  app.use(
    express.json({
      limit: "256kb",
      verify: (req, _res, buf) => {
        if (req.url?.startsWith("/api/v1/webhooks")) {
          (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
        }
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: "64kb" }));

  // Health & readiness probes (mounted before global rate limiter)
  app.use(healthRouter);

  // Global API rate limiter
  app.use("/api", globalLimiter);

  // Root metadata banner
  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        name: "Dreamers Shop API",
        version: "v1",
        frontend: "https://dreamersshop.vercel.app",
        docs: "/api/v1/health",
      },
    });
  });

  // API v1 Router (modules mounted phase-by-phase)
  const v1 = express.Router();
  v1.use(healthRouter);
  app.use("/api/v1", v1);

  // 404 & Centralized Error Handler
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
