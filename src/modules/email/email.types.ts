export interface EmailRecipient {
  name?: string;
  email: string;
}

export interface EmailTrackingOptions {
  opens?: boolean;
  links?: boolean;
  threadReplies?: boolean;
  label?: string;
}

export interface SendEmailInput {
  to: EmailRecipient[];
  cc?: EmailRecipient[];
  bcc?: EmailRecipient[];
  replyTo?: EmailRecipient[];
  subject: string;
  body: string;
  isPlaintext?: boolean;
  grantId?: string;
  trackingOptions?: EmailTrackingOptions;
  /** When true, throws AppError instead of returning a graceful fallback on Nylas errors. */
  strict?: boolean;
}

export type EmailDeliveryMode = "grant" | "transactional_domain" | "fallback";

export interface SendEmailResult {
  delivered: boolean;
  mode: EmailDeliveryMode;
  messageId: string;
  grantId: string | null;
  to: string[];
  subject: string;
}

export interface NylasStatusDto {
  configured: boolean;
  mode: EmailDeliveryMode;
  apiUri: string;
  hasApiKey: boolean;
  hasGrantId: boolean;
  hasTransactionalDomain: boolean;
  hasClientId: boolean;
  hasWebhookSecret: boolean;
  mailFrom: string;
}

export interface ListMessagesInput {
  grantId?: string;
  limit?: number;
  pageToken?: string;
  subject?: string;
  unread?: boolean;
  from?: string;
  to?: string;
}

export type NylasEmailProvider =
  | "google"
  | "microsoft"
  | "icloud"
  | "imap"
  | "ews"
  | "nylas";

export interface OAuthUrlInput {
  loginHint?: string;
  provider?: NylasEmailProvider;
  state?: string;
  redirectUri?: string;
}

export interface OAuthExchangeInput {
  code: string;
  redirectUri?: string;
}

export interface PasswordResetEmailPayload {
  to: string;
  resetToken: string;
  recipientName?: string;
}

export interface OrderConfirmationEmailPayload {
  orderNumber: string;
  recipientName: string;
  recipientEmail: string;
  totalDisplay: string;
  trackingCode: string;
  shippingAddress: string;
  items: Array<{
    name: string;
    colour: string;
    size: string;
    qty: number;
    editionStamp: string;
  }>;
}

export interface OrderStatusEmailPayload {
  orderNumber: string;
  recipientName: string;
  recipientEmail: string;
  statusLabel: string;
  trackingCode: string;
  note?: string;
}

export interface SupportTicketEmailPayload {
  ticketNumber: string;
  name: string;
  email: string;
  topic: string;
  message: string;
}

export interface SupportTicketReplyEmailPayload {
  ticketNumber: string;
  name: string;
  email: string;
  topic: string;
  status: string;
  adminReply: string;
}

export interface WaitlistEmailPayload {
  email: string;
  dropName: string;
}

export interface TestEmailPayload {
  to: string;
  subject?: string;
  message: string;
}
