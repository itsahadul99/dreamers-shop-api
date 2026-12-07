import { Router } from "express";
import { optionalAuth } from "../../middleware/auth.js";
import { reviewLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { catalogController } from "./catalog.controller.js";
import {
  createReviewBodySchema,
  listProductsQuerySchema,
  productIdParamSchema,
} from "./catalog.schema.js";

export const catalogRouter = Router();

/**
 * GET /api/v1/catalog/rack
 * Lean endpoint returning ONLY Admin-curated products flagged `showOnRack: true`.
 */
catalogRouter.get("/rack", asyncHandler(catalogController.getRack));

/**
 * GET /api/v1/catalog/products
 */
catalogRouter.get(
  "/products",
  validate({ query: listProductsQuerySchema }),
  asyncHandler(catalogController.listProducts)
);

/**
 * GET /api/v1/catalog/products/:id
 */
catalogRouter.get(
  "/products/:id",
  validate({ params: productIdParamSchema }),
  asyncHandler(catalogController.getProduct)
);

/**
 * POST /api/v1/catalog/products/:id/reviews
 * Open to everyone. Guests must supply a display name; signed-in customers who
 * bought the product are automatically flagged as verified purchases.
 */
catalogRouter.post(
  "/products/:id/reviews",
  reviewLimiter,
  optionalAuth,
  validate({ params: productIdParamSchema, body: createReviewBodySchema }),
  asyncHandler(catalogController.createReview)
);

/**
 * GET /api/v1/catalog/lookbook
 */
catalogRouter.get("/lookbook", asyncHandler(catalogController.getLookbook));

/**
 * GET /api/v1/catalog/reviews
 */
catalogRouter.get("/reviews", asyncHandler(catalogController.getReviews));
