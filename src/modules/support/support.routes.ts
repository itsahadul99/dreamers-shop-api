import { randomInt } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { optionalAuth, requireAuth } from "../../middleware/auth.js";
import { supportLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const supportRouter = Router();

const createTicketBody = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(160).toLowerCase(),
    topic: z.string().trim().min(2).max(100),
    message: z.string().trim().min(10).max(2000),
  })
  .strict();

const waitlistBody = z
  .object({
    email: z.string().trim().email().max(160).toLowerCase(),
    dropName: z.string().trim().min(2).max(60).optional().default("Capsule 05"),
  })
  .strict();

/**
 * POST /api/v1/support/tickets
 * Studio Desk contact form (/help#contact)
 */
supportRouter.post(
  "/tickets",
  supportLimiter,
  optionalAuth,
  validate({ body: createTicketBody }),
  asyncHandler(async (req, res) => {
    const ticketNumber = `DRM-SUP-${randomInt(1000, 9999)}`;

    const ticket = await prisma.supportTicket.create({
      data: {
        ticketNumber,
        userId: req.user?.id ?? null,
        name: req.body.name,
        email: req.body.email,
        topic: req.body.topic,
        message: req.body.message,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        ticket: {
          id: ticket.id,
          ticketNumber: ticket.ticketNumber,
          topic: ticket.topic,
          status: ticket.status,
          createdAt: ticket.createdAt.toISOString(),
        },
      },
    });
  })
);

/**
 * GET /api/v1/support/tickets
 * Member's own studio support tickets.
 */
supportRouter.get(
  "/tickets",
  requireAuth,
  asyncHandler(async (req, res) => {
    const tickets = await prisma.supportTicket.findMany({
      where: {
        OR: [{ userId: req.user!.id }, { email: req.user!.email }],
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      success: true,
      data: { tickets },
    });
  })
);

/**
 * POST /api/v1/support/waitlist
 * Drop 05 early-access newsletter / waitlist signup.
 */
supportRouter.post(
  "/waitlist",
  supportLimiter,
  validate({ body: waitlistBody }),
  asyncHandler(async (req, res) => {
    const entry = await prisma.dropWaitlist.upsert({
      where: { email: req.body.email },
      update: { dropName: req.body.dropName },
      create: {
        email: req.body.email,
        dropName: req.body.dropName,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        email: entry.email,
        dropName: entry.dropName,
        message: `You're on the ${entry.dropName} early-access list.`,
      },
    });
  })
);
