import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/appError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { serializeUser } from "../auth/auth.service.js";
import {
  addressIdParamsSchema,
  createAddressSchema,
  updateAddressSchema,
  updateProfileSchema,
} from "./account.schema.js";

export const accountRouter = Router();

accountRouter.use(requireAuth);

/**
 * GET /api/v1/account/profile
 * Full member profile, saved addresses, and dashboard summary counts.
 */
accountRouter.get(
  "/profile",
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const [user, addresses, ordersCount, wishlistCount] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.address.findMany({
        where: { userId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      }),
      prisma.order.count({ where: { userId } }),
      prisma.wishlistItem.count({ where: { userId } }),
    ]);

    if (!user) {
      throw new AppError(404, "NOT_FOUND", "User account not found");
    }

    res.status(200).json({
      success: true,
      data: {
        profile: {
          ...serializeUser(user),
          addresses,
          stats: {
            ordersCount,
            wishlistCount,
          },
        },
      },
    });
  })
);

/**
 * PATCH /api/v1/account/profile
 * Update name, handle, phone, default boxy size, or drop alert opt-in.
 */
accountRouter.patch(
  "/profile",
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const data = { ...req.body } as Record<string, unknown>;

    if (typeof data.handle === "string") {
      const normalized = `@${data.handle.replace(/^@/, "").toLowerCase()}`;
      const conflict = await prisma.user.findFirst({
        where: { handle: normalized, NOT: { id: userId } },
        select: { id: true },
      });
      if (conflict) {
        throw new AppError(
          409,
          "CONFLICT",
          `Handle "${normalized}" is already taken`
        );
      }
      data.handle = normalized;
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
    });

    res.status(200).json({
      success: true,
      data: { profile: serializeUser(updated) },
    });
  })
);

/**
 * GET /api/v1/account/addresses
 */
accountRouter.get(
  "/addresses",
  asyncHandler(async (req, res) => {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user!.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });

    res.status(200).json({
      success: true,
      data: { addresses },
    });
  })
);

/**
 * POST /api/v1/account/addresses
 * Enforces single-default invariant transactionally; first address auto-defaults.
 */
accountRouter.post(
  "/addresses",
  validate({ body: createAddressSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;

    const address = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({ where: { userId } });
      if (existingCount >= 10) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          "Maximum of 10 saved addresses reached"
        );
      }

      const shouldBeDefault = Boolean(req.body.isDefault) || existingCount === 0;
      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: req.body.label,
          recipient: req.body.recipient,
          line1: req.body.line1,
          line2: req.body.line2 ?? null,
          city: req.body.city,
          postal: req.body.postal ?? "",
          country: req.body.country,
          isDefault: shouldBeDefault,
        },
      });
    });

    res.status(201).json({
      success: true,
      data: { address },
    });
  })
);

/**
 * PATCH /api/v1/account/addresses/:id
 */
accountRouter.patch(
  "/addresses/:id",
  validate({ params: addressIdParamsSchema, body: updateAddressSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { id } = req.params;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({
        where: { id, userId },
      });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Address not found");
      }

      if (req.body.isDefault === true) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, NOT: { id } },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
        where: { id },
        data: req.body,
      });
    });

    res.status(200).json({
      success: true,
      data: { address: updated },
    });
  })
);

/**
 * PATCH /api/v1/account/addresses/:id/default
 */
accountRouter.patch(
  "/addresses/:id/default",
  validate({ params: addressIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { id } = req.params;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId } });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Address not found");
      }

      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });

      return tx.address.update({
        where: { id },
        data: { isDefault: true },
      });
    });

    res.status(200).json({
      success: true,
      data: { address: updated },
    });
  })
);

/**
 * DELETE /api/v1/account/addresses/:id
 * If deleting the default address, automatically promotes the next remaining address to default.
 */
accountRouter.delete(
  "/addresses/:id",
  validate({ params: addressIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { id } = req.params;

    await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId } });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Address not found");
      }

      await tx.address.delete({ where: { id } });

      if (existing.isDefault) {
        const nextAddr = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: "desc" },
        });
        if (nextAddr) {
          await tx.address.update({
            where: { id: nextAddr.id },
            data: { isDefault: true },
          });
        }
      }
    });

    res.status(200).json({
      success: true,
      data: { deletedId: id },
    });
  })
);
