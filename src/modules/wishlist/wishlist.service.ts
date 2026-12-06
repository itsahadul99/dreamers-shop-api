import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { centsToDollars } from "../../utils/money.js";
import type {
  WishlistMutationResultDto,
  WishlistResponseDto,
} from "./wishlist.types.js";

export const wishlistService = {
  async listWishlist(userId: string): Promise<WishlistResponseDto> {
    const items = await prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        product: {
          include: {
            variants: {
              orderBy: { sortOrder: "asc" },
              take: 1,
            },
          },
        },
      },
    });

    return {
      productIds: items.map((i) => i.productId),
      items: items.map((i) => ({
        id: i.id,
        productId: i.productId,
        savedAt: i.createdAt.toISOString(),
        product: {
          id: i.product.id,
          name: i.product.name,
          priceCents: i.product.priceCents,
          price: centsToDollars(i.product.priceCents),
          gsm: i.product.gsm,
          tint: i.product.tint,
          editionTotal: i.product.editionTotal,
          editionLeft: Math.max(
            0,
            i.product.editionTotal - i.product.editionClaimed
          ),
          image: i.product.variants[0]?.image ?? null,
          defaultVariantId: i.product.variants[0]?.id ?? null,
          defaultVariantName: i.product.variants[0]?.name ?? null,
        },
      })),
    };
  },

  async toggleWishlist(
    userId: string,
    productId: string
  ): Promise<WishlistMutationResultDto> {
    const product = await prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true },
    });
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    const existing = await prisma.wishlistItem.findUnique({
      where: { userId_productId: { userId, productId } },
    });

    if (existing) {
      await prisma.wishlistItem.delete({ where: { id: existing.id } });
      return { productId, saved: false };
    }

    await prisma.wishlistItem.create({
      data: { userId, productId },
    });
    return { productId, saved: true };
  },

  async saveToWishlist(
    userId: string,
    productId: string
  ): Promise<WishlistMutationResultDto> {
    const product = await prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true },
    });
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    await prisma.wishlistItem.upsert({
      where: { userId_productId: { userId, productId } },
      update: {},
      create: { userId, productId },
    });

    return { productId, saved: true };
  },

  async removeFromWishlist(
    userId: string,
    productId: string
  ): Promise<WishlistMutationResultDto> {
    await prisma.wishlistItem.deleteMany({
      where: { userId, productId },
    });

    return { productId, saved: false };
  },
};
