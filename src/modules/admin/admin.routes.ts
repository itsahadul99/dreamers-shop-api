import { Router } from "express";
import { Role } from "@prisma/client";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { adminController } from "./admin.controller.js";
import {
  adjustCreditBodySchema,
  cancelOrderBodySchema,
  createProductBodySchema,
  createPromoBodySchema,
  createVariantBodySchema,
  togglePromoBodySchema,
  updateOrderStatusBodySchema,
  updateProductBodySchema,
  updateSettingsBodySchema,
  updateSkuStockBodySchema,
  updateTicketBodySchema,
} from "./admin.schema.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(Role.ADMIN));

adminRouter.get("/overview", asyncHandler(adminController.getOverview));

adminRouter.get("/orders", asyncHandler(adminController.listOrders));
adminRouter.get("/orders/:orderNumber", asyncHandler(adminController.getOrder));
adminRouter.patch(
  "/orders/:orderNumber/status",
  validate({ body: updateOrderStatusBodySchema }),
  asyncHandler(adminController.updateOrderStatus)
);
adminRouter.post(
  "/orders/:orderNumber/cancel",
  validate({ body: cancelOrderBodySchema }),
  asyncHandler(adminController.cancelOrder)
);

adminRouter.get("/reviews", asyncHandler(adminController.listReviews));
adminRouter.delete("/reviews/:id", asyncHandler(adminController.deleteReview));

adminRouter.get("/products", asyncHandler(adminController.listProducts));
adminRouter.post(
  "/products",
  validate({ body: createProductBodySchema }),
  asyncHandler(adminController.createProduct)
);
adminRouter.patch(
  "/products/:id",
  validate({ body: updateProductBodySchema }),
  asyncHandler(adminController.updateProduct)
);
adminRouter.post(
  "/products/:id/variants",
  validate({ body: createVariantBodySchema }),
  asyncHandler(adminController.createVariant)
);
adminRouter.patch(
  "/skus/:skuId/stock",
  validate({ body: updateSkuStockBodySchema }),
  asyncHandler(adminController.updateSkuStock)
);

adminRouter.get("/promos", asyncHandler(adminController.listPromos));
adminRouter.post(
  "/promos",
  validate({ body: createPromoBodySchema }),
  asyncHandler(adminController.createPromo)
);
adminRouter.patch(
  "/promos/:id",
  validate({ body: togglePromoBodySchema }),
  asyncHandler(adminController.togglePromo)
);

adminRouter.get("/customers", asyncHandler(adminController.listCustomers));
adminRouter.patch(
  "/customers/:id/credit",
  validate({ body: adjustCreditBodySchema }),
  asyncHandler(adminController.adjustCustomerCredit)
);

adminRouter.get("/tickets", asyncHandler(adminController.listTickets));
adminRouter.patch(
  "/tickets/:id",
  validate({ body: updateTicketBodySchema }),
  asyncHandler(adminController.updateTicket)
);

adminRouter.get("/waitlist", asyncHandler(adminController.listWaitlist));

adminRouter.patch(
  "/settings",
  validate({ body: updateSettingsBodySchema }),
  asyncHandler(adminController.updateSettings)
);
