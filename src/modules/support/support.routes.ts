import { Router } from "express";
import { optionalAuth, requireAuth } from "../../middleware/auth.js";
import { supportLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { supportController } from "./support.controller.js";
import {
  createTicketBodySchema,
  waitlistBodySchema,
} from "./support.schema.js";

export const supportRouter = Router();

/**
 * POST /api/v1/support/tickets
 * Studio Desk contact form (/help#contact)
 */
supportRouter.post(
  "/tickets",
  supportLimiter,
  optionalAuth,
  validate({ body: createTicketBodySchema }),
  asyncHandler(supportController.createTicket)
);

/**
 * GET /api/v1/support/tickets
 * Member's own studio support tickets.
 */
supportRouter.get(
  "/tickets",
  requireAuth,
  asyncHandler(supportController.listTickets)
);

/**
 * POST /api/v1/support/waitlist
 * Drop 05 early-access newsletter / waitlist signup.
 */
supportRouter.post(
  "/waitlist",
  supportLimiter,
  validate({ body: waitlistBodySchema }),
  asyncHandler(supportController.joinWaitlist)
);
