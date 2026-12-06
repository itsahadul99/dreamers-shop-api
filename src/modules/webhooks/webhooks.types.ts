export interface StripeWebhookEvent {
  id?: string;
  type?: string;
  data?: {
    object?: {
      id?: string;
      metadata?: {
        orderNumber?: string;
      };
    };
  };
}

export interface NylasWebhookPayload {
  specversion?: string;
  type?: string;
  source?: string;
  id?: string;
  time?: number;
  data?: {
    application_id?: string;
    grant_id?: string;
    object?: Record<string, unknown>;
  };
}

export interface WebhookProcessResult {
  deduplicated?: boolean;
  received?: boolean;
  type?: string;
}
