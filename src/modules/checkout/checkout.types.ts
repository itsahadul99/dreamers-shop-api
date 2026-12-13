import type {
  DeliveryZone,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingMethod,
  Size,
} from "@prisma/client";

export interface CheckoutItemInput {
  productId: string;
  variantId?: string;
  size: Size;
  qty: number;
}

export interface CheckoutQuoteInput {
  items?: CheckoutItemInput[];
  shippingMethod: ShippingMethod;
  /** Optional; derived from the shipping address when omitted. */
  deliveryZone?: DeliveryZone;
  promoCode?: string;
  applyStoreCredit?: boolean;
  email?: string;
}

export interface PlaceOrderInput extends CheckoutQuoteInput {
  recipientName: string;
  recipientEmail: string;
  recipientPhone?: string;
  shippingAddress: string;
  paymentMethod: PaymentMethod;
  cardLast4?: string;
}

export interface SerializedOrderItemDto {
  productId: string;
  variantId: string;
  skuId: string;
  name: string;
  colour: string;
  size: string;
  priceCents: number;
  price: number;
  qty: number;
  image: string;
  tint: string;
  editionStamp: string;
}

export interface SerializedOrderDto {
  id: string;
  internalId: string;
  date: string;
  createdAt: string;
  status: string;
  statusCode: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentSummary: string;
  shippingMethod: string;
  deliveryZone: DeliveryZone | null;
  shippingAddress: string;
  recipientName: string;
  recipientEmail: string;
  trackingCode: string;
  subtotalCents: number;
  subtotal: number;
  bundleDiscountCents: number;
  promoDiscountCents: number;
  creditAppliedCents: number;
  discountCents: number;
  discount: number;
  shippingCostCents: number;
  shippingCost: number;
  totalCents: number;
  total: number;
  items: SerializedOrderItemDto[];
}
