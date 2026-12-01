import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/appError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { centsToDollars } from "../../utils/money.js";

export const wishlistRouter = Router();

wishlistRouter.use(requireAuth);

const productIdParam = z.object({
  productId: z.string().trim().min(1),
});

wishlistRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const items = await prisma.wishlistItem.findMany({
      where: { userId: req.user!.id },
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

    res.status(200).json({
      success: true,
      data: {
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
      },
    });
  })
);

wishlistRouter.post(
  "/:productId/toggle",
  validate({ params: productIdParam }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { productId } = req.params;

    const product = await prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true, name: true },
    });
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    const existing = await prisma.wishlistItem.findUnique({
      where: { userId_productId: { userId, productId } },
    });

    if (existing) {
      await prisma.wishlistItem.delete({ where: { id: existing.id } });
      res.status(200).json({
        success: true,
        data: { productId, saved: false },
      });
      return;
    }

    await prisma.wishlistItem.create({
      data: { userId, productId },
    });

    res.status(201).json({
      success: true,
      data: { productId, saved: true },
    });
  })
);

wishlistRouter.post(
  "/:productId",
  validate({ params: productIdParam }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { productId } = req.params;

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

    res.status(201).json({
      success: true,
      data: { productId, saved: true },
    });
  })
);

wishlistRouter.delete(
  "/:productId",
  validate({ params: productIdParam }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { productId } = req.params;

    await prisma.wishlistItem.deleteMany({
      where: { userId, productId },
    });

    res.status(200).json({
      success: true,
      data: { productId, saved: false },
    });
  })
);
