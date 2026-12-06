import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { serializeUser } from "../auth/auth.service.js";
import type {
  CreateAddressInput,
  MemberProfileDto,
  UpdateAddressInput,
  UpdateProfileInput,
} from "./account.types.js";

export const accountService = {
  async getProfile(userId: string): Promise<MemberProfileDto> {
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

    return {
      ...serializeUser(user),
      addresses,
      stats: {
        ordersCount,
        wishlistCount,
      },
    };
  },

  async updateProfile(userId: string, input: UpdateProfileInput) {
    const data: UpdateProfileInput = { ...input };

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

    return serializeUser(updated);
  },

  async listAddresses(userId: string) {
    return prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });
  },

  async createAddress(userId: string, input: CreateAddressInput) {
    return prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({ where: { userId } });
      if (existingCount >= 10) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          "Maximum of 10 saved addresses reached"
        );
      }

      const shouldBeDefault = Boolean(input.isDefault) || existingCount === 0;
      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: input.label,
          recipient: input.recipient,
          line1: input.line1,
          line2: input.line2 ?? null,
          city: input.city,
          postal: input.postal ?? "",
          country: input.country,
          isDefault: shouldBeDefault,
        },
      });
    });
  },

  async updateAddress(
    userId: string,
    addressId: string,
    input: UpdateAddressInput
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({
        where: { id: addressId, userId },
      });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Address not found");
      }

      if (input.isDefault === true) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, NOT: { id: addressId } },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
        where: { id: addressId },
        data: input,
      });
    });
  },

  async setDefaultAddress(userId: string, addressId: string) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({
        where: { id: addressId, userId },
      });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Address not found");
      }

      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });

      return tx.address.update({
        where: { id: addressId },
        data: { isDefault: true },
      });
    });
  },

  async deleteAddress(userId: string, addressId: string) {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({
        where: { id: addressId, userId },
      });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Address not found");
      }

      await tx.address.delete({ where: { id: addressId } });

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

    return { deletedId: addressId };
  },
};
