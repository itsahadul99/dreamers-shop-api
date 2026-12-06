import { z } from "zod";

export const nylasChallengeQuerySchema = z.object({
  challenge: z.string().min(1),
});
