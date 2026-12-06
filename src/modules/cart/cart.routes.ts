import { Router } from "express";
import { optionalAuth, requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { cartController } from "./cart.controller.js";
import {
  addCartItemSchema,
  skuParamSchema,
  updateCartQtySchema,
} from "./cart.schema.js";

export const cartRouter = Router();

cartRouter.get("/", optionalAuth, asyncHandler(cartController.getCart));

cartRouter.post(
  "/items",
  optionalAuth,
  validate({ body: addCartItemSchema }),
  asyncHandler(cartController.addItem)
);

cartRouter.patch(
  "/items/:skuId",
  optionalAuth,
  validate({ params: skuParamSchema, body: updateCartQtySchema }),
  asyncHandler(cartController.updateItemQty)
);

cartRouter.delete(
  "/items/:skuId",
  optionalAuth,
  validate({ params: skuParamSchema }),
  asyncHandler(cartController.removeItem)
);

cartRouter.delete("/", optionalAuth, asyncHandler(cartController.clearCart));

cartRouter.post(
  "/merge",
  requireAuth,
  asyncHandler(cartController.mergeGuestCart)
);
