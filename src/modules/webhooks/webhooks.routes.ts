import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { webhooksController } from "./webhooks.controller.js";
import { nylasChallengeQuerySchema } from "./webhooks.schema.js";

export const webhooksRouter = Router();

/**
 * POST /api/v1/webhooks/stripe
 * Idempotent raw-body verified webhook handler for payment confirmation & failure stock release.
 */
webhooksRouter.post("/stripe", asyncHandler(webhooksController.handleStripe));

/**
 * GET /api/v1/webhooks/nylas
 * Nylas v3 webhook destination challenge verification.
 */
webhooksRouter.get(
  "/nylas",
  validate({ query: nylasChallengeQuerySchema }),
  asyncHandler(webhooksController.verifyNylasChallenge)
);

/**
 * POST /api/v1/webhooks/nylas
 * Idempotent raw-body HMAC-SHA256 verified webhook handler for Nylas email & grant events.
 */
webhooksRouter.post("/nylas", asyncHandler(webhooksController.handleNylas));
