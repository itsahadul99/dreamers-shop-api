import { Router } from "express";
import { optionalAuth } from "../../middleware/auth.js";
import { promoLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { promosController } from "./promos.controller.js";
import { validatePromoBodySchema } from "./promos.schema.js";

export const promosRouter = Router();

promosRouter.post(
  "/validate",
  promoLimiter,
  optionalAuth,
  validate({ body: validatePromoBodySchema }),
  asyncHandler(promosController.validatePromo)
);
