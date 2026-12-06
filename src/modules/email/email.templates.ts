import { env } from "../../config/env.js";
import { parseMailFrom } from "../../config/nylas.js";
import type {
  OrderConfirmationEmailPayload,
  OrderStatusEmailPayload,
  PasswordResetEmailPayload,
  SupportTicketEmailPayload,
  SupportTicketReplyEmailPayload,
  WaitlistEmailPayload,
} from "./email.types.js";

export interface RenderedEmailTemplate {
  subject: string;
  html: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Resolves the storefront display name consistently across all email headers,
 * subjects, and footers (STORE_NAME -> MAIL_FROM display name -> "Arvyn Shop").
 */
export function getStoreBrandName(): string {
  const fromEnv = env.STORE_NAME?.trim();
  if (fromEnv) return fromEnv;

  const fromMail = parseMailFrom(env.MAIL_FROM).name?.trim();
  if (fromMail) return fromMail;

  return "Arvyn Shop";
}

function getFrontendUrl(): string {
  return env.FRONTEND_URL.replace(/\/$/, "");
}

function renderStatusPill(label: string, tone: "accent" | "dark" | "muted" = "dark"): string {
  const styles =
    tone === "accent"
      ? "background:#fdf1eb;color:#c84b17;border:1px solid #f4cbb8;"
      : tone === "muted"
      ? "background:#f1efe9;color:#52504a;border:1px solid #dfdcd4;"
      : "background:#111214;color:#ffffff;border:1px solid #111214;";

  return `<span style="display:inline-block;padding:4px 10px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;border-radius:999px;${styles}">${escapeHtml(
    label
  )}</span>`;
}

function renderInfoCard(rows: Array<{ label: string; valueHtml: string }>): string {
  const rowsHtml = rows
    .map(
      (row, idx) => `
      <tr>
        <td style="padding:10px 16px;font-size:12px;letter-spacing:0.04em;text-transform:uppercase;color:#6f6c65;${
          idx < rows.length - 1 ? "border-bottom:1px solid #e9e6df;" : ""
        }">${escapeHtml(row.label)}</td>
        <td style="padding:10px 16px;font-size:13px;font-weight:600;color:#111214;text-align:right;${
          idx < rows.length - 1 ? "border-bottom:1px solid #e9e6df;" : ""
        }">${row.valueHtml}</td>
      </tr>`
    )
    .join("");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;background:#f8f7f3;border:1px solid #e7e4dc;border-radius:8px;margin:20px 0;">
    ${rowsHtml}
  </table>`;
}

function renderCtaButton(label: string, href: string): string {
  const safeHref = escapeHtml(href);
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 18px 0;">
    <tr>
      <td style="background:#111214;border-radius:6px;">
        <a href="${safeHref}" style="display:inline-block;padding:13px 26px;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#ffffff;text-decoration:none;">
          ${escapeHtml(label)}
        </a>
      </td>
    </tr>
  </table>`;
}

function wrapBrandedLayout(options: {
  eyebrow: string;
  title: string;
  preheader: string;
  contentHtml: string;
}): string {
  const brand = getStoreBrandName();
  const siteUrl = getFrontendUrl();
  const safeBrand = escapeHtml(brand);
  const safeSiteUrl = escapeHtml(siteUrl);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <title>${escapeHtml(options.title)} — ${safeBrand}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f2f0eb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111214;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
      ${escapeHtml(options.preheader)}
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f2f0eb;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e3e0d8;border-radius:12px;overflow:hidden;">
            <!-- Header Bar -->
            <tr>
              <td style="background-color:#111214;padding:24px 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="font-size:15px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#ffffff;">
                      ${safeBrand}
                    </td>
                    <td align="right" style="font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#e8642a;">
                      ${escapeHtml(options.eyebrow)}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main Content -->
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:#111214;">
                  ${escapeHtml(options.title)}
                </h1>
                <div style="font-size:14px;line-height:1.65;color:#2f2e2a;">
                  ${options.contentHtml}
                </div>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color:#f8f7f3;border-top:1px solid #e7e4dc;padding:20px 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="font-size:12px;line-height:1.5;color:#6f6c65;">
                      <strong style="color:#111214;">${safeBrand}</strong> · Capsule Heavyweights<br/>
                      <a href="${safeSiteUrl}" style="color:#111214;text-decoration:underline;">${safeSiteUrl}</a>
                    </td>
                    <td align="right" valign="top" style="font-size:11px;color:#8c8880;">
                      Automated studio notification
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildPasswordResetTemplate(
  payload: PasswordResetEmailPayload
): RenderedEmailTemplate {
  const brand = getStoreBrandName();
  const resetUrl = `${getFrontendUrl()}/reset-password?token=${encodeURIComponent(
    payload.resetToken
  )}`;
  const greeting = payload.recipientName
    ? `Hi ${escapeHtml(payload.recipientName)},`
    : "Hi,";

  return {
    subject: `Reset your ${brand} password`,
    html: wrapBrandedLayout({
      eyebrow: "Account Security",
      title: "Reset your password",
      preheader: `Use this link to reset your ${brand} password within 30 minutes.`,
      contentHtml: `
        <p style="margin:0 0 14px 0;">${greeting}</p>
        <p style="margin:0 0 14px 0;">We received a request to reset the password for your <strong>${escapeHtml(
          brand
        )}</strong> account. Click below to choose a new password:</p>
        ${renderCtaButton("Reset Password", resetUrl)}
        <p style="margin:0 0 10px 0;font-size:12px;color:#6f6c65;">This link expires in <strong>30 minutes</strong>. If you didn't request a password reset, you can safely ignore this message.</p>
        <p style="margin:0;font-size:11px;color:#8c8880;word-break:break-all;">Or copy this link: ${escapeHtml(
          resetUrl
        )}</p>
      `,
    }),
  };
}

export function buildOrderConfirmationTemplate(
  payload: OrderConfirmationEmailPayload
): RenderedEmailTemplate {
  const brand = getStoreBrandName();
  const orderUrl = `${getFrontendUrl()}/orders/${encodeURIComponent(
    payload.orderNumber
  )}`;

  const itemRows = payload.items
    .map(
      (item, index) => `
      <tr>
        <td style="padding:12px 0;${
          index < payload.items.length - 1 ? "border-bottom:1px solid #ebe8e0;" : ""
        }">
          <div style="font-size:14px;font-weight:600;color:#111214;">${escapeHtml(
            item.name
          )}</div>
          <div style="font-size:12px;color:#6f6c65;margin-top:2px;">
            ${escapeHtml(item.colour)} · Size ${escapeHtml(item.size)} · Edition ${escapeHtml(
        item.editionStamp
      )}
          </div>
        </td>
        <td align="right" valign="top" style="padding:12px 0;font-size:13px;font-weight:600;color:#111214;${
          index < payload.items.length - 1 ? "border-bottom:1px solid #ebe8e0;" : ""
        }">
          ×${item.qty}
        </td>
      </tr>`
    )
    .join("");

  return {
    subject: `Order ${payload.orderNumber} Confirmed — ${brand}`,
    html: wrapBrandedLayout({
      eyebrow: "Order Confirmed",
      title: `We've reserved your pieces`,
      preheader: `Order ${payload.orderNumber} is confirmed. Tracking code: ${payload.trackingCode}.`,
      contentHtml: `
        <p style="margin:0 0 14px 0;">Hi ${escapeHtml(payload.recipientName)},</p>
        <p style="margin:0 0 16px 0;">Thank you for your order with <strong>${escapeHtml(
          brand
        )}</strong>. Your numbered pieces are confirmed and queued in the studio.</p>
        ${renderInfoCard([
          {
            label: "Order Number",
            valueHtml: escapeHtml(payload.orderNumber),
          },
          {
            label: "Status",
            valueHtml: renderStatusPill("Confirmed", "accent"),
          },
          {
            label: "Tracking Code",
            valueHtml: `<span style="font-family:monospace;">${escapeHtml(
              payload.trackingCode
            )}</span>`,
          },
          {
            label: "Order Total",
            valueHtml: `$${escapeHtml(payload.totalDisplay)}`,
          },
        ])}
        <div style="margin:20px 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#6f6c65;">
          Claimed Pieces
        </div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-top:1px solid #ebe8e0;border-bottom:1px solid #ebe8e0;">
          ${itemRows}
        </table>
        <p style="margin:16px 0 0 0;font-size:13px;color:#4a4843;">
          <strong>Shipping to:</strong> ${escapeHtml(payload.shippingAddress)}
        </p>
        ${renderCtaButton("View Order", orderUrl)}
      `,
    }),
  };
}

export function buildOrderStatusUpdateTemplate(
  payload: OrderStatusEmailPayload
): RenderedEmailTemplate {
  const brand = getStoreBrandName();
  const isCancelled = /cancel|refund/i.test(payload.statusLabel);

  return {
    subject: `Order ${payload.orderNumber} — ${payload.statusLabel} | ${brand}`,
    html: wrapBrandedLayout({
      eyebrow: "Order Update",
      title: `Order ${payload.orderNumber}: ${payload.statusLabel}`,
      preheader: `Your ${brand} order ${payload.orderNumber} is now ${payload.statusLabel}.`,
      contentHtml: `
        <p style="margin:0 0 14px 0;">Hi ${escapeHtml(payload.recipientName)},</p>
        <p style="margin:0 0 16px 0;">There's a status update on your <strong>${escapeHtml(
          brand
        )}</strong> order:</p>
        ${renderInfoCard([
          {
            label: "Order Number",
            valueHtml: escapeHtml(payload.orderNumber),
          },
          {
            label: "Current Status",
            valueHtml: renderStatusPill(
              payload.statusLabel,
              isCancelled ? "muted" : "accent"
            ),
          },
          {
            label: "Tracking Code",
            valueHtml: `<span style="font-family:monospace;">${escapeHtml(
              payload.trackingCode
            )}</span>`,
          },
        ])}
        ${
          payload.note
            ? `<div style="background:#f8f7f3;border-left:3px solid #111214;padding:12px 16px;margin:16px 0;font-size:13px;color:#2f2e2a;">
                <strong style="display:block;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#6f6c65;margin-bottom:4px;">Studio Note</strong>
                ${escapeHtml(payload.note)}
              </div>`
            : ""
        }
      `,
    }),
  };
}

export function buildSupportTicketConfirmationTemplate(
  payload: SupportTicketEmailPayload
): RenderedEmailTemplate {
  const brand = getStoreBrandName();

  return {
    subject: `[${payload.ticketNumber}] ${payload.topic} — ${brand} Studio Desk`,
    html: wrapBrandedLayout({
      eyebrow: "Studio Desk",
      title: `We received your inquiry`,
      preheader: `Ticket ${payload.ticketNumber} (${payload.topic}) has been logged by ${brand}.`,
      contentHtml: `
        <p style="margin:0 0 14px 0;">Hi ${escapeHtml(payload.name)},</p>
        <p style="margin:0 0 16px 0;">Our <strong>${escapeHtml(
          brand
        )} Studio Desk</strong> has logged your message and will reply shortly.</p>
        ${renderInfoCard([
          {
            label: "Ticket Number",
            valueHtml: `<span style="font-family:monospace;">${escapeHtml(
              payload.ticketNumber
            )}</span>`,
          },
          {
            label: "Topic",
            valueHtml: escapeHtml(payload.topic),
          },
          {
            label: "Status",
            valueHtml: renderStatusPill("Open", "accent"),
          },
        ])}
        <div style="background:#f8f7f3;border-left:3px solid #e8642a;padding:14px 16px;margin:16px 0;font-size:13px;color:#2f2e2a;white-space:pre-line;">
          ${escapeHtml(payload.message)}
        </div>
      `,
    }),
  };
}

export function buildSupportTicketReplyTemplate(
  payload: SupportTicketReplyEmailPayload
): RenderedEmailTemplate {
  const brand = getStoreBrandName();

  return {
    subject: `Re: [${payload.ticketNumber}] ${payload.topic} — ${brand} Studio Desk`,
    html: wrapBrandedLayout({
      eyebrow: "Studio Desk Reply",
      title: `Update on ticket ${payload.ticketNumber}`,
      preheader: `${brand} Studio Desk replied to your ticket ${payload.ticketNumber}.`,
      contentHtml: `
        <p style="margin:0 0 14px 0;">Hi ${escapeHtml(payload.name)},</p>
        <p style="margin:0 0 16px 0;">Our team at <strong>${escapeHtml(
          brand
        )}</strong> has responded to your inquiry:</p>
        ${renderInfoCard([
          {
            label: "Ticket Number",
            valueHtml: `<span style="font-family:monospace;">${escapeHtml(
              payload.ticketNumber
            )}</span>`,
          },
          {
            label: "Topic",
            valueHtml: escapeHtml(payload.topic),
          },
          {
            label: "Status",
            valueHtml: renderStatusPill(payload.status, "dark"),
          },
        ])}
        <div style="background:#f8f7f3;border-left:3px solid #111214;padding:14px 16px;margin:16px 0;font-size:14px;color:#111214;white-space:pre-line;">
          ${escapeHtml(payload.adminReply)}
        </div>
      `,
    }),
  };
}

export function buildWaitlistConfirmationTemplate(
  payload: WaitlistEmailPayload
): RenderedEmailTemplate {
  const brand = getStoreBrandName();

  return {
    subject: `Early Access Confirmed — ${payload.dropName} | ${brand}`,
    html: wrapBrandedLayout({
      eyebrow: "Early Access",
      title: `You're on the ${payload.dropName} list`,
      preheader: `Early access confirmed for ${payload.dropName} at ${brand}.`,
      contentHtml: `
        <p style="margin:0 0 14px 0;">You're registered for private early access to <strong>${escapeHtml(
          payload.dropName
        )}</strong> at <strong>${escapeHtml(brand)}</strong>.</p>
        ${renderInfoCard([
          {
            label: "Release",
            valueHtml: escapeHtml(payload.dropName),
          },
          {
            label: "Access Tier",
            valueHtml: renderStatusPill("Early Access", "accent"),
          },
        ])}
        <p style="margin:0;">We'll send your private access link ahead of the public release window.</p>
      `,
    }),
  };
}

export function buildTestEmailTemplate(message: string, subject?: string): RenderedEmailTemplate {
  const brand = getStoreBrandName();

  return {
    subject: subject?.trim() || `${brand} — Nylas Email Integration Test`,
    html: wrapBrandedLayout({
      eyebrow: "System Test",
      title: `${brand} email delivery is live`,
      preheader: `Test notification from ${brand}.`,
      contentHtml: `
        <p style="margin:0 0 14px 0;">This is a test email from <strong>${escapeHtml(
          brand
        )}</strong> via Nylas v3.</p>
        <div style="background:#f8f7f3;border-left:3px solid #e8642a;padding:14px 16px;margin:16px 0;font-size:14px;color:#111214;white-space:pre-line;">
          ${escapeHtml(message)}
        </div>
      `,
    }),
  };
}
