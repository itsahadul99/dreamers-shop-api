import { randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { getNylasClient, parseMailFrom } from "../../config/nylas.js";
import { AppError } from "../../utils/appError.js";
import {
  buildOrderConfirmationTemplate,
  buildOrderStatusUpdateTemplate,
  buildPasswordResetTemplate,
  buildSupportTicketConfirmationTemplate,
  buildSupportTicketReplyTemplate,
  buildTestEmailTemplate,
  buildWaitlistConfirmationTemplate,
} from "./email.templates.js";
import type {
  EmailDeliveryMode,
  ListMessagesInput,
  NylasStatusDto,
  OAuthExchangeInput,
  OAuthUrlInput,
  OrderConfirmationEmailPayload,
  OrderStatusEmailPayload,
  PasswordResetEmailPayload,
  SendEmailInput,
  SendEmailResult,
  SupportTicketEmailPayload,
  SupportTicketReplyEmailPayload,
  TestEmailPayload,
  WaitlistEmailPayload,
} from "./email.types.js";

function resolveMode(grantId?: string): EmailDeliveryMode {
  if (!env.NYLAS_API_KEY) return "fallback";
  if (grantId || env.NYLAS_GRANT_ID) return "grant";
  if (env.NYLAS_TRANSACTIONAL_DOMAIN) return "transactional_domain";
  return "fallback";
}

export const emailService = {
  getStatus(): NylasStatusDto {
    const mode = resolveMode();
    return {
      configured: mode !== "fallback",
      mode,
      apiUri: env.NYLAS_API_URI,
      hasApiKey: Boolean(env.NYLAS_API_KEY),
      hasGrantId: Boolean(env.NYLAS_GRANT_ID),
      hasTransactionalDomain: Boolean(env.NYLAS_TRANSACTIONAL_DOMAIN),
      hasClientId: Boolean(env.NYLAS_CLIENT_ID),
      hasWebhookSecret: Boolean(env.NYLAS_WEBHOOK_SECRET),
      mailFrom: env.MAIL_FROM,
    };
  },

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const client = getNylasClient();
    const targetGrantId = input.grantId || env.NYLAS_GRANT_ID || undefined;
    const mode = resolveMode(targetGrantId);
    const toAddresses = input.to.map((r) => r.email);

    if (!client || mode === "fallback") {
      const mockId = `mock-${randomUUID()}`;
      logger.info(
        {
          mode: "fallback",
          messageId: mockId,
          to: toAddresses,
          subject: input.subject,
        },
        "Nylas not configured; logged email in fallback mode"
      );
      return {
        delivered: false,
        mode: "fallback",
        messageId: mockId,
        grantId: null,
        to: toAddresses,
        subject: input.subject,
      };
    }

    const fromSender = parseMailFrom(env.MAIL_FROM);
    const hasValidFrom = fromSender.email.includes("@");
    const requestBody = {
      ...(hasValidFrom ? { from: [fromSender] } : {}),
      to: input.to,
      ...(input.cc?.length ? { cc: input.cc } : {}),
      ...(input.bcc?.length ? { bcc: input.bcc } : {}),
      ...(input.replyTo?.length ? { replyTo: input.replyTo } : {}),
      subject: input.subject,
      body: input.body,
      isPlaintext: input.isPlaintext ?? false,
      ...(input.trackingOptions
        ? { trackingOptions: input.trackingOptions }
        : {}),
    };

    try {
      if (mode === "grant" && targetGrantId) {
        const res = await client.messages.send({
          identifier: targetGrantId,
          requestBody,
        });
        return {
          delivered: true,
          mode: "grant",
          messageId: res.data.id,
          grantId: targetGrantId,
          to: toAddresses,
          subject: input.subject,
        };
      }

      const res = await client.transactionalSend.send({
        domainName: env.NYLAS_TRANSACTIONAL_DOMAIN,
        requestBody,
      });
      return {
        delivered: true,
        mode: "transactional_domain",
        messageId: res.data.messageId,
        grantId: null,
        to: toAddresses,
        subject: input.subject,
      };
    } catch (err) {
      logger.error(
        { err, mode, to: toAddresses, subject: input.subject },
        "Failed to send email via Nylas"
      );
      if (input.strict) {
        throw new AppError(
          502 as never,
          "SERVICE_UNAVAILABLE",
          "Failed to deliver email via Nylas",
          err instanceof Error ? err.message : undefined
        );
      }
      return {
        delivered: false,
        mode,
        messageId: `failed-${randomUUID()}`,
        grantId: targetGrantId ?? null,
        to: toAddresses,
        subject: input.subject,
      };
    }
  },

  async listGrants() {
    const client = getNylasClient();
    if (!client) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "Nylas API key is not configured"
      );
    }

    const response = await client.grants.list();
    return response.data.map((g) => ({
      id: g.id,
      provider: g.provider,
      email: g.email,
      grantStatus: g.grantStatus,
      scope: g.scope,
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
    }));
  },

  async getGrant(grantId: string) {
    const client = getNylasClient();
    if (!client) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "Nylas API key is not configured"
      );
    }

    const response = await client.grants.find({ grantId });
    const g = response.data;
    return {
      id: g.id,
      provider: g.provider,
      email: g.email,
      grantStatus: g.grantStatus,
      scope: g.scope,
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
    };
  },

  async listMessages(input: ListMessagesInput) {
    const client = getNylasClient();
    if (!client) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "Nylas API key is not configured"
      );
    }

    const identifier = input.grantId || env.NYLAS_GRANT_ID;
    if (!identifier) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Provide a grantId or configure NYLAS_GRANT_ID"
      );
    }

    const response = await client.messages.list({
      identifier,
      queryParams: {
        limit: input.limit ?? 20,
        ...(input.pageToken ? { pageToken: input.pageToken } : {}),
        ...(input.subject ? { subject: input.subject } : {}),
        ...(input.unread !== undefined ? { unread: input.unread } : {}),
        ...(input.from ? { from: [input.from] } : {}),
        ...(input.to ? { to: [input.to] } : {}),
      },
    });

    return {
      messages: response.data.map((m) => ({
        id: m.id,
        threadId: m.threadId,
        subject: m.subject ?? "(No subject)",
        snippet: m.snippet ?? "",
        from: m.from ?? [],
        to: m.to ?? [],
        date: m.date,
        unread: m.unread ?? false,
        starred: m.starred ?? false,
      })),
      nextCursor: response.nextCursor ?? null,
    };
  },

  getOAuthUrl(input: OAuthUrlInput) {
    const client = getNylasClient();
    if (!client || !env.NYLAS_CLIENT_ID) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "NYLAS_API_KEY and NYLAS_CLIENT_ID must be configured for OAuth"
      );
    }

    const redirectUri = input.redirectUri || env.NYLAS_CALLBACK_URI;
    if (!redirectUri) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Provide redirectUri or configure NYLAS_CALLBACK_URI"
      );
    }

    const authUrl = client.auth.urlForOAuth2({
      clientId: env.NYLAS_CLIENT_ID,
      redirectUri,
      ...(input.loginHint ? { loginHint: input.loginHint } : {}),
      ...(input.provider ? { provider: input.provider } : {}),
      ...(input.state ? { state: input.state } : {}),
    });

    return { authUrl, redirectUri };
  },

  async exchangeOAuthCode(input: OAuthExchangeInput) {
    const client = getNylasClient();
    if (!client || !env.NYLAS_CLIENT_ID) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "NYLAS_API_KEY and NYLAS_CLIENT_ID must be configured for OAuth"
      );
    }

    const redirectUri = input.redirectUri || env.NYLAS_CALLBACK_URI;
    if (!redirectUri) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Provide redirectUri or configure NYLAS_CALLBACK_URI"
      );
    }

    const tokenRes = await client.auth.exchangeCodeForToken({
      clientId: env.NYLAS_CLIENT_ID,
      redirectUri,
      code: input.code,
    });

    return {
      grantId: tokenRes.grantId,
      email: tokenRes.email,
      provider: tokenRes.provider,
      scope: tokenRes.scope,
    };
  },

  // ---------------------------------------------------------------------------
  // Transactional E-Commerce Emails (safe fire-and-log on failure)
  // ---------------------------------------------------------------------------

  async sendTestEmail(payload: TestEmailPayload): Promise<SendEmailResult> {
    const rendered = buildTestEmailTemplate(payload.message, payload.subject);
    return this.sendEmail({
      to: [{ email: payload.to }],
      subject: rendered.subject,
      body: rendered.html,
      strict: false,
    });
  },

  async sendPasswordResetEmail(
    payload: PasswordResetEmailPayload
  ): Promise<SendEmailResult> {
    const rendered = buildPasswordResetTemplate(payload);
    return this.sendEmail({
      to: [{ email: payload.to, name: payload.recipientName }],
      subject: rendered.subject,
      body: rendered.html,
    });
  },

  async sendOrderConfirmationEmail(
    payload: OrderConfirmationEmailPayload
  ): Promise<SendEmailResult> {
    const rendered = buildOrderConfirmationTemplate(payload);
    return this.sendEmail({
      to: [{ email: payload.recipientEmail, name: payload.recipientName }],
      subject: rendered.subject,
      body: rendered.html,
    });
  },

  async sendOrderStatusUpdateEmail(
    payload: OrderStatusEmailPayload
  ): Promise<SendEmailResult> {
    const rendered = buildOrderStatusUpdateTemplate(payload);
    return this.sendEmail({
      to: [{ email: payload.recipientEmail, name: payload.recipientName }],
      subject: rendered.subject,
      body: rendered.html,
    });
  },

  async sendSupportTicketConfirmationEmail(
    payload: SupportTicketEmailPayload
  ): Promise<SendEmailResult> {
    const rendered = buildSupportTicketConfirmationTemplate(payload);
    return this.sendEmail({
      to: [{ email: payload.email, name: payload.name }],
      subject: rendered.subject,
      body: rendered.html,
    });
  },

  async sendSupportTicketReplyEmail(
    payload: SupportTicketReplyEmailPayload
  ): Promise<SendEmailResult> {
    const rendered = buildSupportTicketReplyTemplate(payload);
    return this.sendEmail({
      to: [{ email: payload.email, name: payload.name }],
      subject: rendered.subject,
      body: rendered.html,
    });
  },

  async sendWaitlistConfirmationEmail(
    payload: WaitlistEmailPayload
  ): Promise<SendEmailResult> {
    const rendered = buildWaitlistConfirmationTemplate(payload);
    return this.sendEmail({
      to: [{ email: payload.email }],
      subject: rendered.subject,
      body: rendered.html,
    });
  },
};
