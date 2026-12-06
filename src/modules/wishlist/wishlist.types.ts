export interface WishlistItemDto {
  id: string;
  productId: string;
  savedAt: string;
  product: {
    id: string;
    name: string;
    priceCents: number;
    price: number;
    gsm: number;
    tint: string;
    editionTotal: number;
    editionLeft: number;
    image: string | null;
    defaultVariantId: string | null;
    defaultVariantName: string | null;
  };
}

export interface WishlistResponseDto {
  productIds: string[];
  items: WishlistItemDto[];
}

export interface WishlistMutationResultDto {
  productId: string;
  saved: boolean;
}
