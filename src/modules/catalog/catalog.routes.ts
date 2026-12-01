import { Router } from "express";
import { Category, OrderStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/appError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { centsToDollars } from "../../utils/money.js";
import { formatSizeOut } from "../auth/auth.service.js";

export const catalogRouter = Router();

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

const listProductsQuery = z.object({
  category: z.string().trim().optional(),
  search: z.string().trim().max(80).optional(),
  sort: z
    .enum(["index", "price_asc", "price_desc", "gsm_desc"])
    .optional()
    .default("index"),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStockOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

const productIdParam = z.object({
  id: z.string().trim().min(1),
});

const createReviewBody = z
  .object({
    rating: z.number().int().min(1).max(5),
    quote: z.string().trim().min(10).max(600),
    city: z.string().trim().max(60).optional().default(""),
  })
  .strict();

function serializeProduct(
  p: {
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
    variants: Array<{
      id: string;
      name: string;
      swatch: string;
      image: string;
      stageBg: string | null;
      skus: Array<{
        id: string;
        size: import("@prisma/client").Size;
        skuCode: string;
        stock: number;
        reservedStock: number;
      }>;
    }>;
    reviews?: Array<{ rating: number }>;
  }
) {
  const reviewList = p.reviews ?? [];
  const reviewCount = reviewList.length;
  const avgRating =
    reviewCount > 0
      ? Number(
          (
            reviewList.reduce((acc, r) => acc + r.rating, 0) / reviewCount
          ).toFixed(1)
        )
      : 4.9;

  const totalAvailableStock = p.variants.reduce(
    (sum, v) =>
      sum +
      v.skus.reduce((s, sku) => s + Math.max(0, sku.stock - sku.reservedStock), 0),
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

/**
 * GET /api/v1/catalog/rack
 * Lean endpoint returning ONLY Admin-curated products flagged `showOnRack: true`.
 * Avoids fetching full catalog/reviews/blurb payload for the boutique rack showcase.
 */
catalogRouter.get(
  "/rack",
  asyncHandler(async (_req, res) => {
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

    res.status(200).json({
      success: true,
      data: {
        items: products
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
          }),
      },
    });
  })
);

/**
 * GET /api/v1/catalog/products
 */
catalogRouter.get(
  "/products",
  validate({ query: listProductsQuery }),
  asyncHandler(async (req, res) => {
    const { category, search, sort, minPrice, maxPrice, inStockOnly } =
      req.query as unknown as z.infer<typeof listProductsQuery>;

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

    res.status(200).json({
      success: true,
      data: {
        capsule: "Capsule 04 · Lucid Heavyweights",
        telemetry: {
          totalEditionLeft,
          totalEditionRun,
          productCount: serialized.length,
        },
        products: serialized,
      },
    });
  })
);

/**
 * GET /api/v1/catalog/products/:id
 */
catalogRouter.get(
  "/products/:id",
  validate({ params: productIdParam }),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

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

    res.status(200).json({
      success: true,
      data: {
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
      },
    });
  })
);

/**
 * POST /api/v1/catalog/products/:id/reviews
 * Authenticated review creation with automatic verified-purchase detection.
 */
catalogRouter.post(
  "/products/:id/reviews",
  requireAuth,
  validate({ params: productIdParam, body: createReviewBody }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { id: productId } = req.params;

    const product = await prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true },
    });
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    const existing = await prisma.review.findFirst({
      where: { productId, userId },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(
        409,
        "CONFLICT",
        "You have already reviewed this piece"
      );
    }

    const [user, purchasedOrder] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true },
      }),
      prisma.order.findFirst({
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
      }),
    ]);

    const review = await prisma.review.create({
      data: {
        productId,
        userId,
        authorName: user?.name ?? "Dreamers Member",
        city: req.body.city ?? "",
        rating: req.body.rating,
        quote: req.body.quote,
        verifiedPurchase: Boolean(purchasedOrder),
      },
    });

    res.status(201).json({
      success: true,
      data: {
        review: {
          id: review.id,
          author: review.authorName,
          city: review.city,
          rating: review.rating,
          quote: review.quote,
          verifiedPurchase: review.verifiedPurchase,
          createdAt: review.createdAt.toISOString(),
        },
      },
    });
  })
);

/**
 * GET /api/v1/catalog/lookbook
 */
catalogRouter.get(
  "/lookbook",
  asyncHandler(async (_req, res) => {
    const shots = await prisma.lookbookShot.findMany({
      orderBy: { sortOrder: "asc" },
    });

    res.status(200).json({
      success: true,
      data: {
        shots: shots.map((s) => ({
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
        })),
      },
    });
  })
);

/**
 * GET /api/v1/catalog/reviews
 */
catalogRouter.get(
  "/reviews",
  asyncHandler(async (_req, res) => {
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

    res.status(200).json({
      success: true,
      data: {
        reviews: reviews.map((r) => ({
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
        })),
      },
    });
  })
);
