import { z } from "zod";

export const createTicketBodySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(160).toLowerCase(),
    topic: z.string().trim().min(2).max(100),
    message: z.string().trim().min(10).max(2000),
  })
  .strict();

export const waitlistBodySchema = z
  .object({
    email: z.string().trim().email().max(160).toLowerCase(),
    dropName: z.string().trim().min(2).max(60).optional().default("Capsule 05"),
  })
  .strict();
