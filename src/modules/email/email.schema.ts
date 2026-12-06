import { z } from "zod";

const recipientSchema = z
  .object({
    name: z.string().trim().max(100).optional(),
    email: z.string().trim().email().max(160).toLowerCase(),
  })
  .strict();

export const sendEmailSchema = z
  .object({
    to: z.array(recipientSchema).min(1).max(50),
    cc: z.array(recipientSchema).max(20).optional(),
    bcc: z.array(recipientSchema).max(20).optional(),
    replyTo: z.array(recipientSchema).max(5).optional(),
    subject: z.string().trim().min(1).max(240),
    body: z.string().trim().min(1).max(100_000),
    isPlaintext: z.boolean().optional().default(false),
    grantId: z.string().trim().min(1).max(128).optional(),
    trackingOptions: z
      .object({
        opens: z.boolean().optional(),
        links: z.boolean().optional(),
        threadReplies: z.boolean().optional(),
        label: z.string().trim().max(256).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const sendTestEmailSchema = z
  .object({
    to: z.string().trim().email().max(160).toLowerCase(),
    subject: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .default("Dreamers Shop — Nylas Email Integration Test"),
    message: z
      .string()
      .trim()
      .min(1)
      .max(5000)
      .optional()
      .default("Your Nylas v3 email integration is live and working."),
  })
  .strict();

export const listMessagesQuerySchema = z.object({
  grantId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  pageToken: z.string().trim().min(1).optional(),
  subject: z.string().trim().max(200).optional(),
  unread: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  from: z.string().trim().email().optional(),
  to: z.string().trim().email().optional(),
});

export const oauthUrlQuerySchema = z.object({
  loginHint: z.string().trim().email().optional(),
  provider: z
    .enum(["google", "microsoft", "icloud", "imap", "ews", "nylas"])
    .optional(),
  state: z.string().trim().max(256).optional(),
  redirectUri: z.string().trim().url().optional(),
});

export const oauthExchangeBodySchema = z
  .object({
    code: z.string().trim().min(1),
    redirectUri: z.string().trim().url().optional(),
  })
  .strict();

export const grantIdParamsSchema = z.object({
  grantId: z.string().trim().min(1),
});
