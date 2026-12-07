import type {
  Category,
  OrderStatus,
  ProductStatus,
  PromoType,
  TicketStatus,
} from "@prisma/client";

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}

export interface PaginationMetaDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export interface UpdateOrderStatusInput {
  status: OrderStatus;
  trackingCode?: string;
  note?: string;
}

export interface CreateProductInput {
  id: string;
  name: string;
  category: Category;
  priceCents: number;
  gsm: number;
  editionTotal: number;
  tint: string;
  tag?: string | null;
  blurb: string;
  status: ProductStatus;
  variant: {
    id: string;
    name: string;
    swatch: string;
    image: string;
  };
  initialStock?: {
    S: number;
    M: number;
    L: number;
    XL: number;
    XXL: number;
  };
}

export interface UpdateProductInput {
  name?: string;
  category?: Category;
  priceCents?: number;
  gsm?: number;
  editionTotal?: number;
  tint?: string;
  tag?: string | null;
  blurb?: string;
  status?: ProductStatus;
  showOnRack?: boolean;
}

export interface CreateVariantInput {
  id: string;
  name: string;
  swatch: string;
  image: string;
  defaultStockPerSize: number;
}

export interface UpdateSkuStockInput {
  stock: number;
  note: string;
}

export interface CreatePromoInput {
  code: string;
  description: string;
  type: PromoType;
  value: number;
  minSubtotalCents: number;
  maxUses?: number | null;
  perUserLimit: number;
  expiresAt?: string | null;
}

export interface AdjustCreditInput {
  deltaCents: number;
  note: string;
}

export interface UpdateTicketInput {
  status: TicketStatus;
  adminReply?: string;
}

export interface UpdateSettingsInput {
  storeName?: string;
  shortMark?: string;
  tagline?: string;
  collectionLabel?: string;
  supportEmail?: string;
  logoUrl?: string | null;
  brandAccent?: string;
  brandSecondary?: string;
  brandPageBg?: string;
  brandInk?: string;
  brandSoftInk?: string;
  heroHeadlineSmall?: string;
  heroHeadlineBig?: string;
  heroBadgeLeft?: string;
  heroBadgeRight?: string;
  footerBlurb?: string;
  currencyCode?: string;
  currencySymbol?: string;
  currencyLocale?: string;
  exchangeRate?: number;
  freeShippingThresholdCents?: number;
  standardShippingCents?: number;
  expressShippingCents?: number;
  signupBonusCents?: number;
}
