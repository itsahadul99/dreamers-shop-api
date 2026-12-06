import { Router } from "express";
import { optionalAuth } from "../../middleware/auth.js";
import { checkoutLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { checkoutController } from "./checkout.controller.js";
import {
  placeOrderBodySchema,
  quoteBodySchema,
} from "./checkout.schema.js";

export const checkoutRouter = Router();

checkoutRouter.post(
  "/quote",
  optionalAuth,
  validate({ body: quoteBodySchema }),
  asyncHandler(checkoutController.getQuote)
);

checkoutRouter.post(
  "/",
  checkoutLimiter,
  optionalAuth,
  validate({ body: placeOrderBodySchema }),
  asyncHandler(checkoutController.placeOrder)
);
