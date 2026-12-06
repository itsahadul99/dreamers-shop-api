import { randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { getNylasClient, parseMailFrom } from "../../config/nylas.js";
import { AppError } from "../../utils/appError.js";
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
  WaitlistEmailPayload,
} from "./email.types.js";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function wrapEmailLayout(title: string, contentHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#f5f4f1;font-family:Arial,Helvetica,sans-serif;color:#141414;">
    <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e4e1db;padding:32px;">
      <div style="font-size:12px;letter-spacing:0.16em;text-transform:uppercase;color:#73706a;margin-bottom:12px;">
        Dreamers Shop · Capsule Studio
      </div>
      <h1 style="font-size:22px;line-height:1.3;margin:0 0 16px 0;color:#141414;">${escapeHtml(
        title
      )}</h1>
      <div style="font-size:14px;line-height:1.6;color:#2c2b28;">
        ${contentHtml}
      </div>
      <hr style="border:none;border-top:1px solid #ebe8e2;margin:28px 0 16px 0;" />
      <p style="font-size:12px;color:#73706a;margin:0;">
        Dreamers Shop · <a href="${escapeHtml(
          env.FRONTEND_URL
        )}" style="color:#141414;">${escapeHtml(env.FRONTEND_URL)}</a>
      </p>
    </div>
  </body>
</html>`;
}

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

  async sendPasswordResetEmail(
    payload: PasswordResetEmailPayload
  ): Promise<SendEmailResult> {
    const base = env.FRONTEND_URL.replace(/\/$/, "");
    const resetUrl = `${base}/reset-password?token=${encodeURIComponent(
      payload.resetToken
    )}`;
    const greeting = payload.recipientName
      ? `Hi ${escapeHtml(payload.recipientName)},`
      : "Hi,";

    const body = wrapEmailLayout(
      "Reset your Dreamers Shop password",
      `<p>${greeting}</p>
       <p>We received a request to reset your password. Use the link below within the next 30 minutes:</p>
       <p style="margin:24px 0;">
         <a href="${escapeHtml(
           resetUrl
         )}" style="display:inline-block;background:#141414;color:#ffffff;padding:12px 22px;text-decoration:none;font-weight:bold;">
           Reset Password
         </a>
       </p>
       <p style="font-size:12px;color:#73706a;">If you did not request this, you can safely ignore this email.</p>`
    );

    return this.sendEmail({
      to: [{ email: payload.to, name: payload.recipientName }],
      subject: "Reset your Dreamers Shop password",
      body,
    });
  },

  async sendOrderConfirmationEmail(
    payload: OrderConfirmationEmailPayload
  ): Promise<SendEmailResult> {
    const itemsRows = payload.items
      .map(
        (item) =>
          `<tr>
            <td style="padding:8px 0;border-bottom:1px solid #ebe8e2;">
              <strong>${escapeHtml(item.name)}</strong> (${escapeHtml(
            item.colour
          )}, ${escapeHtml(item.size)})<br/>
              <span style="font-size:12px;color:#73706a;">Edition ${escapeHtml(
                item.editionStamp
              )}</span>
            </td>
            <td style="padding:8px 0;border-bottom:1px solid #ebe8e2;text-align:right;">x${
              item.qty
            }</td>
          </tr>`
      )
      .join("");

    const body = wrapEmailLayout(
      `Order ${payload.orderNumber} confirmed`,
      `<p>Hi ${escapeHtml(payload.recipientName)},</p>
       <p>Thank you for claiming your pieces from Dreamers Shop. Your order <strong>${escapeHtml(
         payload.orderNumber
       )}</strong> is confirmed.</p>
       <table style="width:100%;border-collapse:collapse;margin:16px 0;">
         ${itemsRows}
       </table>
       <p><strong>Total:</strong> $${escapeHtml(payload.totalDisplay)}<br/>
          <strong>Tracking Code:</strong> ${escapeHtml(payload.trackingCode)}<br/>
          <strong>Shipping Address:</strong> ${escapeHtml(
            payload.shippingAddress
          )}</p>`
    );

    return this.sendEmail({
      to: [{ email: payload.recipientEmail, name: payload.recipientName }],
      subject: `Order ${payload.orderNumber} Confirmed — Dreamers Shop`,
      body,
    });
  },

  async sendOrderStatusUpdateEmail(
    payload: OrderStatusEmailPayload
  ): Promise<SendEmailResult> {
    const body = wrapEmailLayout(
      `Order ${payload.orderNumber} — ${payload.statusLabel}`,
      `<p>Hi ${escapeHtml(payload.recipientName)},</p>
       <p>Your order <strong>${escapeHtml(
         payload.orderNumber
       )}</strong> status has been updated to <strong>${escapeHtml(
        payload.statusLabel
      )}</strong>.</p>
       <p><strong>Tracking Code:</strong> ${escapeHtml(payload.trackingCode)}</p>
       ${
         payload.note
           ? `<p><strong>Studio Note:</strong> ${escapeHtml(payload.note)}</p>`
           : ""
       }`
    );

    return this.sendEmail({
      to: [{ email: payload.recipientEmail, name: payload.recipientName }],
      subject: `Order ${payload.orderNumber} Update: ${payload.statusLabel}`,
      body,
    });
  },

  async sendSupportTicketConfirmationEmail(
    payload: SupportTicketEmailPayload
  ): Promise<SendEmailResult> {
    const body = wrapEmailLayout(
      `Studio Desk received ticket ${payload.ticketNumber}`,
      `<p>Hi ${escapeHtml(payload.name)},</p>
       <p>We've logged your inquiry under ticket <strong>${escapeHtml(
         payload.ticketNumber
       )}</strong>.</p>
       <p><strong>Topic:</strong> ${escapeHtml(payload.topic)}</p>
       <blockquote style="border-left:3px solid #141414;padding-left:12px;margin:16px 0;color:#4a4843;">
         ${escapeHtml(payload.message)}
       </blockquote>
       <p>Our Studio Desk team will follow up shortly.</p>`
    );

    return this.sendEmail({
      to: [{ email: payload.email, name: payload.name }],
      subject: `[${payload.ticketNumber}] ${payload.topic} — Dreamers Studio Desk`,
      body,
    });
  },

  async sendWaitlistConfirmationEmail(
    payload: WaitlistEmailPayload
  ): Promise<SendEmailResult> {
    const body = wrapEmailLayout(
      `You're on the ${payload.dropName} list`,
      `<p>You're registered for early access to <strong>${escapeHtml(
        payload.dropName
      )}</strong>.</p>
       <p>We'll email you ahead of public release with private access details.</p>`
    );

    return this.sendEmail({
      to: [{ email: payload.email }],
      subject: `Early Access Confirmed — ${payload.dropName}`,
      body,
    });
  },
};
