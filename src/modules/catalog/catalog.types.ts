import type { Category, Size } from "@prisma/client";

export interface ProductFilterQuery {
  category?: string;
  search?: string;
  sort: "index" | "price_asc" | "price_desc" | "gsm_desc";
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
}

export interface CreateReviewInput {
  rating: number;
  quote: string;
  city: string;
  name?: string;
  website?: string;
}

export interface RawProductForSerialization {
  id: string;
  indexCode: string;
  name: string;
  category: Category;
  categorySingular: string;
  priceCents: number;
  gsm: number;
  editionTotal: number;
  editionClaimed: number;
  tint: string;
  tag: string | null;
  blurb: string;
  specs?: unknown;
  variants: Array<{
    id: string;
    name: string;
    swatch: string;
    image: string;
    stageBg: string | null;
    skus: Array<{
      id: string;
      size: Size;
      skuCode: string;
      stock: number;
      reservedStock: number;
    }>;
  }>;
  reviews?: Array<{ rating: number }>;
}

export interface SerializedProductDto {
  id: string;
  index: string;
  name: string;
  category: string;
  categorySingular: string;
  priceCents: number;
  price: number;
  gsm: number;
  editionTotal: number;
  editionClaimed: number;
  editionLeft: number;
  totalAvailableStock: number;
  rating: number;
  reviewsCount: number;
  tint: string;
  tag: string | null;
  blurb: string;
  specs: Record<string, string> | null;
  variants: Array<{
    id: string;
    name: string;
    swatch: string;
    image: string;
    stageBg: string | null;
    sizes: Array<{
      skuId: string;
      skuCode: string;
      size: string;
      available: number;
      inStock: boolean;
    }>;
  }>;
}
