import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { wishlistController } from "./wishlist.controller.js";
import { productIdParamSchema } from "./wishlist.schema.js";

export const wishlistRouter = Router();

wishlistRouter.use(requireAuth);

wishlistRouter.get("/", asyncHandler(wishlistController.list));

wishlistRouter.post(
  "/:productId/toggle",
  validate({ params: productIdParamSchema }),
  asyncHandler(wishlistController.toggle)
);

wishlistRouter.post(
  "/:productId",
  validate({ params: productIdParamSchema }),
  asyncHandler(wishlistController.add)
);

wishlistRouter.delete(
  "/:productId",
  validate({ params: productIdParamSchema }),
  asyncHandler(wishlistController.remove)
);
