import { Router } from "express";
import { optionalAuth, requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ordersController } from "./orders.controller.js";
import {
  cancelOrderBodySchema,
  orderNumberParamSchema,
} from "./orders.schema.js";

export const ordersRouter = Router();

/**
 * GET /api/v1/orders
 * Authenticated member's full order history.
 */
ordersRouter.get("/", requireAuth, asyncHandler(ordersController.listOrders));

/**
 * GET /api/v1/orders/:orderNumber
 * Owner, Admin, or Guest with matching ?email=... can view order details.
 */
ordersRouter.get(
  "/:orderNumber",
  optionalAuth,
  validate({ params: orderNumberParamSchema }),
  asyncHandler(ordersController.getOrder)
);

/**
 * POST /api/v1/orders/:orderNumber/cancel
 * Only allowed before hand-numbering begins (PENDING_PAYMENT or CONFIRMED).
 * Atomically restores SKU stock, editionClaimed, and applied store credit.
 */
ordersRouter.post(
  "/:orderNumber/cancel",
  requireAuth,
  validate({ params: orderNumberParamSchema, body: cancelOrderBodySchema }),
  asyncHandler(ordersController.cancelOrder)
);
