import { Router } from "express";
import { Role } from "@prisma/client";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { emailController } from "./email.controller.js";
import {
  grantIdParamsSchema,
  listMessagesQuerySchema,
  oauthExchangeBodySchema,
  oauthUrlQuerySchema,
  sendEmailSchema,
  sendTestEmailSchema,
} from "./email.schema.js";

export const emailRouter = Router();

emailRouter.use(requireAuth, requireRole(Role.ADMIN));

emailRouter.get("/status", asyncHandler(emailController.getStatus));

emailRouter.post(
  "/send",
  validate({ body: sendEmailSchema }),
  asyncHandler(emailController.sendEmail)
);

emailRouter.post(
  "/test",
  validate({ body: sendTestEmailSchema }),
  asyncHandler(emailController.sendTestEmail)
);

emailRouter.get("/grants", asyncHandler(emailController.listGrants));

emailRouter.get(
  "/grants/:grantId",
  validate({ params: grantIdParamsSchema }),
  asyncHandler(emailController.getGrant)
);

emailRouter.get(
  "/messages",
  validate({ query: listMessagesQuerySchema }),
  asyncHandler(emailController.listMessages)
);

emailRouter.get(
  "/oauth/url",
  validate({ query: oauthUrlQuerySchema }),
  asyncHandler(emailController.getOAuthUrl)
);

emailRouter.post(
  "/oauth/exchange",
  validate({ body: oauthExchangeBodySchema }),
  asyncHandler(emailController.exchangeOAuthCode)
);
