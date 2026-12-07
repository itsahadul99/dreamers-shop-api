import { createHash, randomBytes, randomUUID } from "node:crypto";
import argon2 from "argon2";
import jwt, { type SignOptions } from "jsonwebtoken";
import { MemberTier, Size, type User } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { centsToDollars } from "../../utils/money.js";
import { isSuperAdminEmail } from "../../middleware/auth.js";
import { emailService } from "../email/email.service.js";
import type {
  AuthSessionMeta,
  AuthSessionResult,
  LoginInput,
  RegisterInput,
  SerializedUserDto,
} from "./auth.types.js";

export const REFRESH_COOKIE_NAME = "dreamers_rt";

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function generateOpaqueToken(): string {
  return randomBytes(48).toString("base64url");
}

export function formatSizeOut(size: Size): string {
  return size === Size.XXL ? "2XL" : size;
}

export function serializeUser(user: User): SerializedUserDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    handle: user.handle,
    phone: user.phone,
    role: user.role,
    isSuperAdmin: user.role === "ADMIN" && isSuperAdminEmail(user.email),
    tier:
      user.tier === MemberTier.FOUNDING_DREAMER
        ? "Founding Dreamer"
        : "Lucid Member",
    memberNo: `#${String(user.memberSeq).padStart(3, "0")}`,
    defaultSize: formatSizeOut(user.defaultSize),
    dropAlerts: user.dropAlerts,
    storeCreditCents: user.storeCreditCents,
    storeCredit: centsToDollars(user.storeCreditCents),
    emailVerified: user.emailVerified,
    joinedDate: user.createdAt.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    }),
    createdAt: user.createdAt.toISOString(),
  };
}

function signAccessToken(user: Pick<User, "id" | "email" | "role">): string {
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: "access",
    },
    env.JWT_ACCESS_SECRET,
    options
  );
}

async function issueSessionTokens(
  user: User,
  meta: { userAgent?: string; ipAddress?: string; familyId?: string }
) {
  const accessToken = signAccessToken(user);
  const rawRefreshToken = generateOpaqueToken();
  const tokenHash = hashToken(rawRefreshToken);
  const familyId = meta.familyId ?? randomUUID();
  const expiresAt = new Date(
    Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000
  );

  const created = await prisma.refreshToken.create({
    data: {
      tokenHash,
      familyId,
      userId: user.id,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 255),
      ipAddress: meta.ipAddress?.slice(0, 64),
    },
  });

  return {
    accessToken,
    rawRefreshToken,
    refreshRecordId: created.id,
    expiresAt,
  };
}

function buildUniqueHandle(rawHandle: string | undefined, name: string): string {
  const base = (rawHandle || name)
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9._-]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 20);
  const safeBase = base.length >= 3 ? base : "dreamer";
  return `@${safeBase}`;
}

export const authService = {
  async register(
    input: RegisterInput,
    meta: AuthSessionMeta
  ): Promise<AuthSessionResult> {
    const existing = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(
        409,
        "CONFLICT",
        "An account with this email already exists"
      );
    }

    let handle = buildUniqueHandle(input.handle, input.name);
    const handleTaken = await prisma.user.findUnique({
      where: { handle },
      select: { id: true },
    });
    if (handleTaken) {
      handle = `${handle.slice(0, 22)}.${randomBytes(2).toString("hex")}`;
    }

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    });

    // Read admin-configurable signup bonus (0 by default — no hardcoded promo)
    const settings = await prisma.storeSettings.findUnique({
      where: { id: "default" },
      select: { signupBonusCents: true },
    });
    const signupBonusCents = settings?.signupBonusCents ?? 0;

    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        name: input.name,
        handle,
        phone: input.phone ?? "",
        defaultSize: input.defaultSize ?? Size.M,
        tier: MemberTier.LUCID_MEMBER,
        storeCreditCents: signupBonusCents,
      },
    });

    const session = await issueSessionTokens(user, meta);

    return {
      user: serializeUser(user),
      accessToken: session.accessToken,
      rawRefreshToken: session.rawRefreshToken,
      expiresAt: session.expiresAt,
    };
  },

  async login(
    input: LoginInput,
    meta: AuthSessionMeta
  ): Promise<AuthSessionResult> {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
    }

    const session = await issueSessionTokens(user, meta);

    return {
      user: serializeUser(user),
      accessToken: session.accessToken,
      rawRefreshToken: session.rawRefreshToken,
      expiresAt: session.expiresAt,
    };
  },

  /**
   * Rotates refresh token and protects against stolen-token replay:
   * If an already-revoked token is replayed, the entire token family is immediately invalidated.
   */
  async refresh(
    rawToken: string | undefined,
    meta: { userAgent?: string; ipAddress?: string }
  ) {
    if (!rawToken) {
      throw new AppError(401, "UNAUTHORIZED", "Refresh token missing");
    }

    const tokenHash = hashToken(rawToken);
    const existing = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid refresh token");
    }

    // Reuse detection: token was already rotated/revoked -> revoke entire family!
    if (existing.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Session invalidated due to token reuse. Please sign in again."
      );
    }

    if (existing.expiresAt <= new Date()) {
      await prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      throw new AppError(401, "UNAUTHORIZED", "Refresh token expired");
    }

    const nextSession = await issueSessionTokens(existing.user, {
      ...meta,
      familyId: existing.familyId,
    });

    await prisma.refreshToken.update({
      where: { id: existing.id },
      data: {
        revokedAt: new Date(),
        replacedById: nextSession.refreshRecordId,
      },
    });

    return {
      user: serializeUser(existing.user),
      accessToken: nextSession.accessToken,
      rawRefreshToken: nextSession.rawRefreshToken,
      expiresAt: nextSession.expiresAt,
    };
  },

  async logout(rawToken: string | undefined) {
    if (!rawToken) return;
    const tokenHash = hashToken(rawToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async logoutAll(userId: string) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new AppError(404, "NOT_FOUND", "User account not found");
    }
    return serializeUser(user);
  },

  async forgotPassword(email: string) {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true },
    });

    // Always return cleanly to avoid leaking whether an email is registered
    if (!user) {
      return { resetTokenForDev: undefined };
    }

    const rawToken = generateOpaqueToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await prisma.passwordResetToken.create({
      data: {
        tokenHash,
        userId: user.id,
        expiresAt,
      },
    });

    await emailService.sendPasswordResetEmail({
      to: user.email,
      resetToken: rawToken,
      recipientName: user.name,
    });

    // In dev/test also return token for verification; production relies on Nylas delivery
    return {
      resetTokenForDev: env.isProd ? undefined : rawToken,
    };
  },

  async resetPassword(rawToken: string, newPassword: string) {
    const tokenHash = hashToken(rawToken);
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Password reset token is invalid or expired"
      );
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      // Revoke all active sessions on password reset
      prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  },

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError(404, "NOT_FOUND", "User not found");
    }

    const valid = await argon2.verify(user.passwordHash, currentPassword);
    if (!valid) {
      throw new AppError(401, "UNAUTHORIZED", "Current password is incorrect");
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      }),
      prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  },
};
