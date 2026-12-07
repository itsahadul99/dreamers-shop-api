import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import { corsOptions } from "./config/cors.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { globalLimiter } from "./middleware/rateLimit.js";
import { notFoundHandler } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { accountRouter } from "./modules/account/account.routes.js";
import { wishlistRouter } from "./modules/wishlist/wishlist.routes.js";
import { catalogRouter } from "./modules/catalog/catalog.routes.js";
import { cartRouter } from "./modules/cart/cart.routes.js";
import { promosRouter } from "./modules/promos/promos.routes.js";
import { checkoutRouter } from "./modules/checkout/checkout.routes.js";
import { ordersRouter } from "./modules/orders/orders.routes.js";
import { supportRouter } from "./modules/support/support.routes.js";
import { webhooksRouter } from "./modules/webhooks/webhooks.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { emailRouter } from "./modules/email/email.routes.js";
import { settingsRouter } from "./modules/settings/settings.routes.js";
import { platformRouter } from "./modules/platform/platform.routes.js";
import { brandContextMiddleware } from "./middleware/brandContext.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(requestIdMiddleware);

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

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  // Accepts ALL localhost origins + dreamersshop.vercel.app + CORS_ORIGINS
  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));

  app.use(compression());
  app.use(cookieParser(env.COOKIE_SECRET));

  // Preserve rawBody for Stripe HMAC webhook signature verification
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

  // Liveness & readiness probes
  app.use(healthRouter);

  // Global API rate limit
  app.use("/api", globalLimiter);

  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        name: `${env.STORE_NAME || "Storefront"} API`,
        version: "v1",
        frontend: env.FRONTEND_URL,
        endpoints: {
          health: "/health",
          ready: "/ready",
          auth: "/api/v1/auth",
          account: "/api/v1/account",
          wishlist: "/api/v1/wishlist",
          catalog: "/api/v1/catalog",
          cart: "/api/v1/cart",
          promos: "/api/v1/promos",
          checkout: "/api/v1/checkout",
          orders: "/api/v1/orders",
          support: "/api/v1/support",
          webhooks: "/api/v1/webhooks",
          admin: "/api/v1/admin",
          platform: "/api/v1/platform",
          email: "/api/v1/email",
          settings: "/api/v1/settings",
        },
      },
    });
  });

  // API v1 Modules (brandContext binds per-app DB from ENV and checks active status)
  const v1 = express.Router();
  v1.use(healthRouter);
  v1.use(brandContextMiddleware);
  v1.use("/auth", authRouter);
  v1.use("/account", accountRouter);
  v1.use("/wishlist", wishlistRouter);
  v1.use("/catalog", catalogRouter);
  v1.use("/cart", cartRouter);
  v1.use("/promos", promosRouter);
  v1.use("/checkout", checkoutRouter);
  v1.use("/orders", ordersRouter);
  v1.use("/support", supportRouter);
  v1.use("/webhooks", webhooksRouter);
  v1.use("/admin", adminRouter);
  v1.use("/platform", platformRouter);
  v1.use("/email", emailRouter);
  v1.use("/settings", settingsRouter);
  app.use("/api/v1", v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
