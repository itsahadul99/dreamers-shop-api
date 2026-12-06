import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { accountController } from "./account.controller.js";
import {
  addressIdParamsSchema,
  createAddressSchema,
  updateAddressSchema,
  updateProfileSchema,
} from "./account.schema.js";

export const accountRouter = Router();

accountRouter.use(requireAuth);

/**
 * GET /api/v1/account/profile
 * Full member profile, saved addresses, and dashboard summary counts.
 */
accountRouter.get("/profile", asyncHandler(accountController.getProfile));

/**
 * PATCH /api/v1/account/profile
 * Update name, handle, phone, default boxy size, or drop alert opt-in.
 */
accountRouter.patch(
  "/profile",
  validate({ body: updateProfileSchema }),
  asyncHandler(accountController.updateProfile)
);

/**
 * GET /api/v1/account/addresses
 */
accountRouter.get("/addresses", asyncHandler(accountController.listAddresses));

/**
 * POST /api/v1/account/addresses
 * Enforces single-default invariant transactionally; first address auto-defaults.
 */
accountRouter.post(
  "/addresses",
  validate({ body: createAddressSchema }),
  asyncHandler(accountController.createAddress)
);

/**
 * PATCH /api/v1/account/addresses/:id
 */
accountRouter.patch(
  "/addresses/:id",
  validate({ params: addressIdParamsSchema, body: updateAddressSchema }),
  asyncHandler(accountController.updateAddress)
);

/**
 * PATCH /api/v1/account/addresses/:id/default
 */
accountRouter.patch(
  "/addresses/:id/default",
  validate({ params: addressIdParamsSchema }),
  asyncHandler(accountController.setDefaultAddress)
);

/**
 * DELETE /api/v1/account/addresses/:id
 * If deleting the default address, automatically promotes the next remaining address to default.
 */
accountRouter.delete(
  "/addresses/:id",
  validate({ params: addressIdParamsSchema }),
  asyncHandler(accountController.deleteAddress)
);
