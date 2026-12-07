import type { NextFunction, Request, Response } from "express";
import { resolveBrandContext } from "../config/brands.js";
import { getPrismaForDatabaseUrl, prismaStore } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";

export interface ResolvedBrandInfo {
  appName: string;
  displayName: string;
  isActive: boolean;
  inactiveMessage: string;
  databaseEnvKey: string;
}

declare global {
  namespace Express {
    interface Request {
      brand?: ResolvedBrandInfo;
    }
  }
}

const BYPASS_INACTIVE_PREFIXES = [
  "/health",
  "/ready",
  "/platform",
  "/auth",
  "/account",
  "/settings",
  "/admin",
  "/webhooks",
];

/**
 * Resolves the target brand from `X-App-Name` (or `?app=` / default ENV),
 * binds the brand's isolated PrismaClient from backend ENV to AsyncLocalStorage,
 * and blocks storefront traffic when a Super Admin marks the brand inactive.
 */
export async function brandContextMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const requestedApp =
      req.header("x-app-name") ||
      (typeof req.query.app === "string" ? req.query.app : undefined);

    const resolved = await resolveBrandContext(requestedApp);
    req.brand = {
      appName: resolved.appName,
      displayName: resolved.displayName,
      isActive: resolved.isActive,
      inactiveMessage: resolved.inactiveMessage,
      databaseEnvKey: resolved.databaseEnvKey,
    };

    const bypassInactive = BYPASS_INACTIVE_PREFIXES.some((prefix) =>
      req.path.startsWith(prefix)
    );

    if (!resolved.isActive && !bypassInactive) {
      next(
        new AppError(
          503,
          "BRAND_INACTIVE" as never,
          resolved.inactiveMessage || "This storefront is currently inactive."
        )
      );
      return;
    }

    const brandPrisma = getPrismaForDatabaseUrl(resolved.databaseUrl);
    prismaStore.run(brandPrisma, () => next());
  } catch (err) {
    next(err);
  }
}
