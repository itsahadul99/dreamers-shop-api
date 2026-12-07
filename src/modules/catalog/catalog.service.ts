import { Category, OrderStatus } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { centsToDollars } from "../../utils/money.js";
import { formatSizeOut } from "../auth/auth.service.js";
import type {
  CreateReviewInput,
  ProductFilterQuery,
  RawProductForSerialization,
  SerializedProductDto,
} from "./catalog.types.js";

const CATEGORY_MAP: Record<string, Category> = {
  hoodies: Category.HOODIES,
  crewnecks: Category.CREWNECKS,
  tees: Category.TEES,
  jackets: Category.JACKETS,
};

const CATEGORY_DISPLAY: Record<Category, string> = {
  [Category.HOODIES]: "Hoodies",
  [Category.CREWNECKS]: "Crewnecks",
  [Category.TEES]: "Tees",
  [Category.JACKETS]: "Jackets",
};

/** Keep only string→string entries from the stored JSON spec sheet. */
export function normalizeSpecs(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string" && v.trim()) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

export function serializeProduct(
  p: RawProductForSerialization
): SerializedProductDto {
  const reviewList = p.reviews ?? [];
  const reviewCount = reviewList.length;
  const avgRating =
    reviewCount > 0
      ? Number(
          (
            reviewList.reduce((acc, r) => acc + r.rating, 0) / reviewCount
          ).toFixed(1)
        )
      : 0; // no reviews yet — never invent a rating

  const totalAvailableStock = p.variants.reduce(
    (sum, v) =>
      sum +
      v.skus.reduce(
        (s, sku) => s + Math.max(0, sku.stock - sku.reservedStock),
        0
      ),
    0
  );

  return {
    id: p.id,
    index: p.indexCode,
    name: p.name,
    category: CATEGORY_DISPLAY[p.category],
    categorySingular: p.categorySingular,
    priceCents: p.priceCents,
    price: centsToDollars(p.priceCents),
    gsm: p.gsm,
    editionTotal: p.editionTotal,
    editionClaimed: p.editionClaimed,
    editionLeft: Math.max(0, p.editionTotal - p.editionClaimed),
    totalAvailableStock,
    rating: avgRating,
    reviewsCount: reviewCount,
    tint: p.tint,
    tag: p.tag,
    blurb: p.blurb,
    specs: normalizeSpecs(p.specs),
    variants: p.variants.map((v) => ({
      id: v.id,
      name: v.name,
      swatch: v.swatch,
      image: v.image,
      stageBg: v.stageBg,
      sizes: v.skus.map((sku) => ({
        skuId: sku.id,
        skuCode: sku.skuCode,
        size: formatSizeOut(sku.size),
        available: Math.max(0, sku.stock - sku.reservedStock),
        inStock: sku.stock - sku.reservedStock > 0,
      })),
    })),
  };
}

export const catalogService = {
  async getRackItems() {
    const products = await prisma.product.findMany({
      where: { isActive: true, showOnRack: true },
      orderBy: [{ createdAt: "desc" }, { indexCode: "asc" }],
      take: 10,
      select: {
        id: true,
        name: true,
        priceCents: true,
        gsm: true,
        tint: true,
        categorySingular: true,
        variants: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: {
            id: true,
            name: true,
            swatch: true,
            image: true,
            skus: {
              select: {
                size: true,
                stock: true,
                reservedStock: true,
              },
            },
          },
        },
      },
    });

    return products
      .filter((p) => p.variants.length > 0)
      .map((p) => {
        const v = p.variants[0];
        const availableSizes = v.skus
          .filter((s) => s.stock - s.reservedStock > 0)
          .map((s) => formatSizeOut(s.size));
        return {
          id: p.id,
          name: p.name,
          categorySingular: p.categorySingular,
          price: centsToDollars(p.priceCents),
          gsm: p.gsm,
          tint: p.tint,
          variantId: v.id,
          variantName: v.name,
          swatch: v.swatch,
          image: v.image,
          inStock: availableSizes.length > 0,
          firstAvailableSize: availableSizes[0] ?? null,
        };
      });
  },

  async listProducts(query: ProductFilterQuery) {
    const { category, search, sort, minPrice, maxPrice, inStockOnly } = query;
    const where: Record<string, unknown> = { isActive: true };

    if (category && category.toLowerCase() !== "all") {
      const mapped = CATEGORY_MAP[category.toLowerCase()];
      if (!mapped) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `Unknown category "${category}". Use All, Hoodies, Crewnecks, Tees, or Jackets.`
        );
      }
      where.category = mapped;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.priceCents = {
        ...(minPrice !== undefined ? { gte: Math.round(minPrice * 100) } : {}),
        ...(maxPrice !== undefined ? { lte: Math.round(maxPrice * 100) } : {}),
      };
    }

    if (inStockOnly) {
      where.variants = {
        some: {
          skus: {
            some: { stock: { gt: 0 } },
          },
        },
      };
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { blurb: { contains: search, mode: "insensitive" } },
        { tag: { contains: search, mode: "insensitive" } },
      ];
    }

    const orderBy =
      sort === "price_asc"
        ? [{ priceCents: "asc" as const }]
        : sort === "price_desc"
        ? [{ priceCents: "desc" as const }]
        : sort === "gsm_desc"
        ? [{ gsm: "desc" as const }]
        : [{ createdAt: "desc" as const }, { indexCode: "asc" as const }];

    const products = await prisma.product.findMany({
      where,
      orderBy,
      include: {
        variants: {
          orderBy: { sortOrder: "asc" },
          include: { skus: true },
        },
        reviews: { select: { rating: true } },
      },
    });

    const serialized = products.map(serializeProduct);
    const totalEditionLeft = serialized.reduce((s, p) => s + p.editionLeft, 0);
    const totalEditionRun = serialized.reduce((s, p) => s + p.editionTotal, 0);

    return {
      capsule: "Capsule 04 · Lucid Heavyweights",
      telemetry: {
        totalEditionLeft,
        totalEditionRun,
        productCount: serialized.length,
      },
      products: serialized,
    };
  },

  async getProductById(id: string) {
    const product = await prisma.product.findFirst({
      where: { id, isActive: true },
      include: {
        variants: {
          orderBy: { sortOrder: "asc" },
          include: { skus: true },
        },
        reviews: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!product) {
      throw new AppError(404, "NOT_FOUND", `Product "${id}" not found`);
    }

    const related = await prisma.product.findMany({
      where: { isActive: true, NOT: { id } },
      orderBy: { indexCode: "asc" },
      take: 3,
      include: {
        variants: {
          orderBy: { sortOrder: "asc" },
          include: { skus: true },
        },
        reviews: { select: { rating: true } },
      },
    });

    return {
      product: serializeProduct(product),
      reviews: product.reviews.map((r) => ({
        id: r.id,
        author: r.authorName,
        city: r.city,
        rating: r.rating,
        quote: r.quote,
        verifiedPurchase: r.verifiedPurchase,
        createdAt: r.createdAt.toISOString(),
      })),
      related: related.map(serializeProduct),
    };
  },

  async createReview(
    userId: string | undefined,
    productId: string,
    input: CreateReviewInput
  ) {
    // Honeypot tripped: pretend success so bots don't learn the check exists.
    if (input.website) {
      return {
        id: "pending",
        author: input.name ?? "Guest",
        city: input.city ?? "",
        rating: input.rating,
        quote: input.quote,
        verifiedPurchase: false,
        createdAt: new Date().toISOString(),
      };
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true },
    });
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    // Members: one review per product. Guests: block exact duplicate text.
    const existing = await prisma.review.findFirst({
      where: userId
        ? { productId, userId }
        : { productId, userId: null, quote: input.quote },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(
        409,
        "CONFLICT",
        userId
          ? "You have already reviewed this product"
          : "This review has already been posted"
      );
    }

    if (!userId && !input.name) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Please enter your name to post a review"
      );
    }

    const [user, purchasedOrder] = await Promise.all([
      userId
        ? prisma.user.findUnique({
            where: { id: userId },
            select: { name: true },
          })
        : Promise.resolve(null),
      userId
        ? prisma.order.findFirst({
        where: {
          userId,
          status: {
            in: [
              OrderStatus.CONFIRMED,
              OrderStatus.HAND_NUMBERED,
              OrderStatus.DISPATCHED,
              OrderStatus.DELIVERED,
            ],
          },
          items: { some: { productId } },
        },
        select: { id: true },
      })
        : Promise.resolve(null),
    ]);

    const review = await prisma.review.create({
      data: {
        productId,
        userId,
        authorName: user?.name ?? input.name ?? "Guest",
        city: input.city ?? "",
        rating: input.rating,
        quote: input.quote,
        verifiedPurchase: Boolean(purchasedOrder),
      },
    });

    return {
      id: review.id,
      author: review.authorName,
      city: review.city,
      rating: review.rating,
      quote: review.quote,
      verifiedPurchase: review.verifiedPurchase,
      createdAt: review.createdAt.toISOString(),
    };
  },

  async getLookbookShots() {
    const shots = await prisma.lookbookShot.findMany({
      orderBy: { sortOrder: "asc" },
    });

    return shots.map((s) => ({
      id: s.id,
      layout: s.layout,
      slot: s.slot,
      time: s.time,
      title: s.title,
      location: s.location,
      image: s.image,
      productId: s.productId,
      variantId: s.variantId,
      hotspot: { x: s.hotspotX, y: s.hotspotY },
    }));
  },

  async getRecentReviews() {
    const reviews = await prisma.review.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        product: {
          include: {
            variants: { orderBy: { sortOrder: "asc" }, take: 1 },
          },
        },
      },
    });

    return reviews.map((r) => ({
      id: r.id,
      author: r.authorName,
      city: r.city,
      productId: r.productId,
      productName: r.product.name,
      image: r.product.variants[0]?.image ?? null,
      tint: r.product.tint,
      stars: r.rating,
      quote: r.quote,
      verifiedPurchase: r.verifiedPurchase,
    }));
  },
};
