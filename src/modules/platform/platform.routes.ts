import { Router } from "express";
import { z } from "zod";
import {
  invalidateBrandCache,
  loadBrandsFromEnv,
  syncBrandsFromEnv,
} from "../../config/brands.js";
import { controlPrisma } from "../../config/prisma.js";
import { requireAuth, requireSuperAdmin } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/appError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const platformRouter = Router();

platformRouter.use(requireAuth, requireSuperAdmin);

const appNameParamsSchema = z.object({
  appName: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_-]+$/i),
});

const updateBrandBodySchema = z
  .object({
    displayName: z.string().trim().min(2).max(80).optional(),
    isActive: z.boolean().optional(),
    inactiveMessage: z.string().trim().min(4).max(240).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "Provide displayName, isActive, or inactiveMessage",
  });

const upsertBrandBodySchema = z
  .object({
    appName: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .toLowerCase()
      .regex(/^[a-z0-9_-]+$/),
    displayName: z.string().trim().min(2).max(80),
    frontendUrl: z.string().trim().max(300).optional().default(""),
    apiUrl: z.string().trim().max(300).optional().default(""),
    databaseEnvKey: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .optional()
      .default("DATABASE_URL"),
    isActive: z.boolean().optional().default(true),
    inactiveMessage: z
      .string()
      .trim()
      .min(4)
      .max(240)
      .optional()
      .default("This storefront is temporarily unavailable."),
  })
  .strict();

function serializeBrand(row: {
  appName: string;
  displayName: string;
  frontendUrl: string;
  apiUrl: string;
  databaseEnvKey: string;
  isActive: boolean;
  inactiveMessage: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  const envBrands = loadBrandsFromEnv();
  const hasEnvDb =
    Boolean(process.env[row.databaseEnvKey]?.trim()) ||
    Boolean(envBrands.get(row.appName)?.databaseUrl);

  return {
    appName: row.appName,
    displayName: row.displayName,
    frontendUrl: row.frontendUrl,
    apiUrl: row.apiUrl,
    databaseEnvKey: row.databaseEnvKey,
    dbConfiguredInEnv: hasEnvDb,
    definedInEnv: envBrands.has(row.appName),
    isActive: row.isActive,
    inactiveMessage: row.inactiveMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * GET /api/v1/platform/brands
 * Lists all brands configured in backend ENV and persisted in the Brand Registry.
 */
platformRouter.get(
  "/brands",
  asyncHandler(async (_req, res) => {
    await syncBrandsFromEnv();
    const rows = await controlPrisma.brand.findMany({
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    });
    res.status(200).json({
      success: true,
      data: {
        brands: rows.map(serializeBrand),
      },
    });
  })
);

/**
 * POST /api/v1/platform/brands
 * Registers a brand metadata entry referencing a backend ENV database key.
 */
platformRouter.post(
  "/brands",
  validate({ body: upsertBrandBodySchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof upsertBrandBodySchema>;
    const row = await controlPrisma.brand.upsert({
      where: { appName: body.appName },
      update: {
        displayName: body.displayName,
        frontendUrl: body.frontendUrl,
        apiUrl: body.apiUrl,
        databaseEnvKey: body.databaseEnvKey,
        isActive: body.isActive,
        inactiveMessage: body.inactiveMessage,
      },
      create: body,
    });
    invalidateBrandCache(row.appName);

    res.status(201).json({
      success: true,
      data: { brand: serializeBrand(row) },
    });
  })
);

/**
 * PATCH /api/v1/platform/brands/:appName
 * Super Admin toggle to activate/deactivate a brand or update its unavailable notice.
 */
platformRouter.patch(
  "/brands/:appName",
  validate({ params: appNameParamsSchema, body: updateBrandBodySchema }),
  asyncHandler(async (req, res) => {
    const appName = req.params.appName.toLowerCase();
    const body = req.body as z.infer<typeof updateBrandBodySchema>;

    const existing = await controlPrisma.brand.findUnique({ where: { appName } });
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", `Brand "${appName}" not found`);
    }

    const updated = await controlPrisma.brand.update({
      where: { appName },
      data: body,
    });
    invalidateBrandCache(appName);

    await controlPrisma.auditLog.create({
      data: {
        actorId: req.user!.id,
        action:
          body.isActive === false
            ? "PLATFORM_BRAND_DEACTIVATED"
            : body.isActive === true
            ? "PLATFORM_BRAND_ACTIVATED"
            : "PLATFORM_BRAND_UPDATED",
        entityType: "Brand",
        entityId: appName,
        meta: body as object,
      },
    });

    res.status(200).json({
      success: true,
      data: { brand: serializeBrand(updated) },
    });
  })
);
