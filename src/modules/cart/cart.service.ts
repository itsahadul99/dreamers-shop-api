import { randomBytes } from "node:crypto";
import { Category, Size } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { applyPercentDiscount, centsToDollars } from "../../utils/money.js";
import { formatSizeOut } from "../auth/auth.service.js";

export const GUEST_CART_COOKIE = "dreamers_cart";
const GUEST_CART_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface CartIdentity {
  userId?: string;
  guestToken?: string;
}

const cartInclude = {
  items: {
    orderBy: { createdAt: "asc" as const },
    include: {
      sku: {
        include: {
          variant: {
            include: {
              product: true,
            },
          },
        },
      },
    },
  },
};

export function generateGuestCartToken(): string {
  return randomBytes(24).toString("base64url");
}

/**
 * Calculates Fit Studio 15% bundle discount server-side when the cart pairs
 * a Base piece (Tees / Crewnecks) with an Outer piece (Hoodies / Jackets).
 */
export function calculateFitStudioBundleDiscount(
  items: Array<{
    category: Category;
    unitPriceCents: number;
    qty: number;
  }>
): { pairsCount: number; bundleDiscountCents: number } {
  const baseUnitPrices: number[] = [];
  const outerUnitPrices: number[] = [];

  for (const item of items) {
    const isBase =
      item.category === Category.TEES || item.category === Category.CREWNECKS;
    const isOuter =
      item.category === Category.HOODIES || item.category === Category.JACKETS;

    for (let i = 0; i < item.qty; i++) {
      if (isBase) baseUnitPrices.push(item.unitPriceCents);
      else if (isOuter) outerUnitPrices.push(item.unitPriceCents);
    }
  }

  // Pair highest-value items first so customer gets best legitimate bundle savings
  baseUnitPrices.sort((a, b) => b - a);
  outerUnitPrices.sort((a, b) => b - a);

  const pairsCount = Math.min(baseUnitPrices.length, outerUnitPrices.length);
  let bundleDiscountCents = 0;
  for (let i = 0; i < pairsCount; i++) {
    const pairSubtotal = baseUnitPrices[i] + outerUnitPrices[i];
    bundleDiscountCents += applyPercentDiscount(pairSubtotal, 15);
  }

  return { pairsCount, bundleDiscountCents };
}

export async function findOrCreateCart(identity: CartIdentity) {
  if (identity.userId) {
    const existing = await prisma.cart.findUnique({
      where: { userId: identity.userId },
      include: cartInclude,
    });
    if (existing) return existing;

    return prisma.cart.create({
      data: { userId: identity.userId },
      include: cartInclude,
    });
  }

  const token = identity.guestToken ?? generateGuestCartToken();
  const existing = await prisma.cart.findUnique({
    where: { guestToken: token },
    include: cartInclude,
  });
  if (existing) return existing;

  return prisma.cart.create({
    data: {
      guestToken: token,
      expiresAt: new Date(Date.now() + GUEST_CART_TTL_MS),
    },
    include: cartInclude,
  });
}

export function serializeCart(
  cart: Awaited<ReturnType<typeof findOrCreateCart>> | null
) {
  if (!cart) {
    return {
      id: null,
      guestToken: null,
      itemCount: 0,
      subtotalCents: 0,
      subtotal: 0,
      bundlePairs: 0,
      bundleDiscountCents: 0,
      bundleDiscount: 0,
      freeShippingThresholdCents: env.FREE_SHIPPING_THRESHOLD_CENTS,
      remainingForFreeShippingCents: env.FREE_SHIPPING_THRESHOLD_CENTS,
      items: [],
      warnings: [],
    };
  }

  const warnings: Array<{
    skuId: string;
    type: "PRICE_CHANGED" | "INSUFFICIENT_STOCK" | "UNAVAILABLE";
    message: string;
  }> = [];

  const items = cart.items.map((item) => {
    const sku = item.sku;
    const variant = sku.variant;
    const product = variant.product;
    const available = Math.max(0, sku.stock - sku.reservedStock);

    if (!product.isActive) {
      warnings.push({
        skuId: sku.id,
        type: "UNAVAILABLE",
        message: `${product.name} is no longer available`,
      });
    } else if (item.qty > available) {
      warnings.push({
        skuId: sku.id,
        type: "INSUFFICIENT_STOCK",
        message:
          available === 0
            ? `${product.name} (${formatSizeOut(sku.size)}) is now sold out`
            : `Only ${available} left of ${product.name} (${formatSizeOut(
                sku.size
              )})`,
      });
    }

    if (item.priceSnapshotCents !== product.priceCents) {
      warnings.push({
        skuId: sku.id,
        type: "PRICE_CHANGED",
        message: `Price updated for ${product.name} ($${centsToDollars(
          product.priceCents
        )})`,
      });
    }

    return {
      skuId: sku.id,
      skuCode: sku.skuCode,
      key: `${product.id}:${variant.id}:${formatSizeOut(sku.size)}`,
      productId: product.id,
      variantId: variant.id,
      name: product.name,
      colour: variant.name,
      category: product.category,
      size: formatSizeOut(sku.size),
      gsm: product.gsm,
      unitPriceCents: product.priceCents,
      price: centsToDollars(product.priceCents),
      lineTotalCents: product.priceCents * item.qty,
      lineTotal: centsToDollars(product.priceCents * item.qty),
      image: variant.image,
      tint: product.tint,
      qty: item.qty,
      availableStock: available,
    };
  });

  const itemCount = items.reduce((sum, i) => sum + i.qty, 0);
  const subtotalCents = items.reduce((sum, i) => sum + i.lineTotalCents, 0);
  const { pairsCount, bundleDiscountCents } =
    calculateFitStudioBundleDiscount(items);
  const remainingForFreeShippingCents = Math.max(
    0,
    env.FREE_SHIPPING_THRESHOLD_CENTS - subtotalCents
  );

  return {
    id: cart.id,
    guestToken: cart.guestToken,
    itemCount,
    subtotalCents,
    subtotal: centsToDollars(subtotalCents),
    bundlePairs: pairsCount,
    bundleDiscountCents,
    bundleDiscount: centsToDollars(bundleDiscountCents),
    freeShippingThresholdCents: env.FREE_SHIPPING_THRESHOLD_CENTS,
    remainingForFreeShippingCents,
    items,
    warnings,
  };
}

export const cartService = {
  async getCart(identity: CartIdentity) {
    if (!identity.userId && !identity.guestToken) {
      return serializeCart(null);
    }

    const cart = identity.userId
      ? await prisma.cart.findUnique({
          where: { userId: identity.userId },
          include: cartInclude,
        })
      : await prisma.cart.findUnique({
          where: { guestToken: identity.guestToken },
          include: cartInclude,
        });

    return serializeCart(cart);
  },

  async addItem(
    identity: CartIdentity,
    input: { productId: string; variantId?: string; size: Size; qty: number }
  ) {
    const product = await prisma.product.findFirst({
      where: { id: input.productId, isActive: true },
      include: {
        variants: {
          orderBy: { sortOrder: "asc" },
          include: { skus: true },
        },
      },
    });

    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    const variant = input.variantId
      ? product.variants.find((v) => v.id === input.variantId)
      : product.variants[0];

    if (!variant) {
      throw new AppError(404, "NOT_FOUND", "Selected colorway not found");
    }

    const sku = variant.skus.find((s) => s.size === input.size);
    if (!sku) {
      throw new AppError(404, "NOT_FOUND", "Selected size not available");
    }

    const available = Math.max(0, sku.stock - sku.reservedStock);
    if (available <= 0) {
      throw new AppError(
        409,
        "OUT_OF_STOCK",
        `${product.name} (${variant.name}, ${formatSizeOut(
          input.size
        )}) is sold out`,
        { available: 0 }
      );
    }

    const cart = await findOrCreateCart(identity);
    const existingItem = cart.items.find((i) => i.skuId === sku.id);
    const nextQty = (existingItem?.qty ?? 0) + input.qty;

    if (nextQty > available) {
      throw new AppError(
        409,
        "OUT_OF_STOCK",
        `Only ${available} piece${available === 1 ? "" : "s"} left in size ${formatSizeOut(
          input.size
        )}`,
        { available, requested: nextQty }
      );
    }

    await prisma.cartItem.upsert({
      where: { cartId_skuId: { cartId: cart.id, skuId: sku.id } },
      update: { qty: nextQty, priceSnapshotCents: product.priceCents },
      create: {
        cartId: cart.id,
        skuId: sku.id,
        qty: input.qty,
        priceSnapshotCents: product.priceCents,
      },
    });

    const refreshed = await prisma.cart.findUnique({
      where: { id: cart.id },
      include: cartInclude,
    });

    return serializeCart(refreshed);
  },

  async updateItemQty(identity: CartIdentity, skuId: string, qty: number) {
    if (!identity.userId && !identity.guestToken) {
      throw new AppError(404, "NOT_FOUND", "Cart not found");
    }

    const cart = await findOrCreateCart(identity);

    if (qty <= 0) {
      await prisma.cartItem.deleteMany({
        where: { cartId: cart.id, skuId },
      });
    } else {
      const sku = await prisma.productSku.findUnique({
        where: { id: skuId },
        include: { variant: { include: { product: true } } },
      });
      if (!sku) {
        throw new AppError(404, "NOT_FOUND", "Item SKU not found");
      }

      const available = Math.max(0, sku.stock - sku.reservedStock);
      if (qty > available) {
        throw new AppError(
          409,
          "OUT_OF_STOCK",
          `Only ${available} piece${available === 1 ? "" : "s"} available`,
          { available, requested: qty }
        );
      }

      await prisma.cartItem.upsert({
        where: { cartId_skuId: { cartId: cart.id, skuId } },
        update: {
          qty,
          priceSnapshotCents: sku.variant.product.priceCents,
        },
        create: {
          cartId: cart.id,
          skuId,
          qty,
          priceSnapshotCents: sku.variant.product.priceCents,
        },
      });
    }

    const refreshed = await prisma.cart.findUnique({
      where: { id: cart.id },
      include: cartInclude,
    });
    return serializeCart(refreshed);
  },

  async removeItem(identity: CartIdentity, skuId: string) {
    return this.updateItemQty(identity, skuId, 0);
  },

  async clearCart(identity: CartIdentity) {
    if (!identity.userId && !identity.guestToken) {
      return serializeCart(null);
    }

    const cart = identity.userId
      ? await prisma.cart.findUnique({ where: { userId: identity.userId } })
      : await prisma.cart.findUnique({
          where: { guestToken: identity.guestToken },
        });

    if (cart) {
      await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    const refreshed = cart
      ? await prisma.cart.findUnique({
          where: { id: cart.id },
          include: cartInclude,
        })
      : null;

    return serializeCart(refreshed);
  },

  /**
   * Merges a guest cart into an authenticated user's cart, clamping quantities to live stock.
   */
  async mergeGuestCart(userId: string, guestToken: string | undefined) {
    const userCart = await findOrCreateCart({ userId });

    if (!guestToken) {
      return serializeCart(userCart);
    }

    const guestCart = await prisma.cart.findUnique({
      where: { guestToken },
      include: cartInclude,
    });

    if (!guestCart || guestCart.items.length === 0) {
      if (guestCart) {
        await prisma.cart.delete({ where: { id: guestCart.id } });
      }
      return serializeCart(userCart);
    }

    await prisma.$transaction(async (tx) => {
      for (const gItem of guestCart.items) {
        const available = Math.max(
          0,
          gItem.sku.stock - gItem.sku.reservedStock
        );
        if (available <= 0) continue;

        const existing = await tx.cartItem.findUnique({
          where: {
            cartId_skuId: { cartId: userCart.id, skuId: gItem.skuId },
          },
        });
        const mergedQty = Math.min(available, (existing?.qty ?? 0) + gItem.qty);

        await tx.cartItem.upsert({
          where: {
            cartId_skuId: { cartId: userCart.id, skuId: gItem.skuId },
          },
          update: {
            qty: mergedQty,
            priceSnapshotCents: gItem.sku.variant.product.priceCents,
          },
          create: {
            cartId: userCart.id,
            skuId: gItem.skuId,
            qty: mergedQty,
            priceSnapshotCents: gItem.sku.variant.product.priceCents,
          },
        });
      }

      await tx.cart.delete({ where: { id: guestCart.id } });
    });

    const refreshed = await prisma.cart.findUnique({
      where: { id: userCart.id },
      include: cartInclude,
    });
    return serializeCart(refreshed);
  },
};
