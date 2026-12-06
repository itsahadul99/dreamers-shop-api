import type { Category, Size } from "@prisma/client";

export interface CartIdentity {
  userId?: string;
  guestToken?: string;
}

export interface AddCartItemInput {
  productId: string;
  variantId?: string;
  size: Size;
  qty: number;
}

export interface BundleDiscountResult {
  pairsCount: number;
  bundleDiscountCents: number;
}

export interface CartWarningDto {
  skuId: string;
  type: "PRICE_CHANGED" | "INSUFFICIENT_STOCK" | "UNAVAILABLE";
  message: string;
}

export interface CartItemDto {
  skuId: string;
  skuCode: string;
  key: string;
  productId: string;
  variantId: string;
  name: string;
  colour: string;
  category: Category;
  size: string;
  gsm: number;
  unitPriceCents: number;
  price: number;
  lineTotalCents: number;
  lineTotal: number;
  image: string;
  tint: string;
  qty: number;
  availableStock: number;
}

export interface SerializedCartDto {
  id: string | null;
  guestToken: string | null;
  itemCount: number;
  subtotalCents: number;
  subtotal: number;
  bundlePairs: number;
  bundleDiscountCents: number;
  bundleDiscount: number;
  freeShippingThresholdCents: number;
  remainingForFreeShippingCents: number;
  items: CartItemDto[];
  warnings: CartWarningDto[];
}
