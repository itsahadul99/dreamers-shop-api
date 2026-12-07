import { env } from "./env.js";
import { logger } from "./logger.js";
import { controlPrisma } from "./prisma.js";

export interface EnvBrandDefinition {
  appName: string;
  displayName: string;
  frontendUrl: string;
  apiUrl: string;
  databaseEnvKey: string;
  databaseUrl: string;
}

interface RawBrandJson {
  appName?: string;
  displayName?: string;
  frontendUrl?: string;
  apiUrl?: string;
  databaseEnvKey?: string;
  databaseUrl?: string;
}

function normalizeAppName(name: string | undefined | null): string {
  const cleaned = (name ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return cleaned || "arvyn";
}

function normalizeOrigin(url: string | undefined): string {
  return (url ?? "").trim().replace(/\/$/, "");
}

/**
 * Resolves all storefront brand configurations declared in backend ENV:
 * 1) Primary default app (DEFAULT_APP_NAME / STORE_NAME / FRONTEND_URL / DATABASE_URL)
 * 2) Optional JSON array in BRANDS_CONFIG
 * 3) Convention env keys: BRAND_<APP>_DATABASE_URL (+ _NAME, _FRONTEND_URL, _API_URL)
 */
export function loadBrandsFromEnv(): Map<string, EnvBrandDefinition> {
  const map = new Map<string, EnvBrandDefinition>();

  const defaultKey = normalizeAppName(env.DEFAULT_APP_NAME);
  map.set(defaultKey, {
    appName: defaultKey,
    displayName: env.STORE_NAME || "Arvyn Shop",
    frontendUrl: normalizeOrigin(env.FRONTEND_URL),
    apiUrl: normalizeOrigin(env.API_PUBLIC_URL),
    databaseEnvKey: "DATABASE_URL",
    databaseUrl: env.DATABASE_URL,
  });

  if (env.BRANDS_CONFIG.trim()) {
    try {
      const parsed = JSON.parse(env.BRANDS_CONFIG) as RawBrandJson[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item?.appName) continue;
          const appName = normalizeAppName(item.appName);
          const dbEnvKey = item.databaseEnvKey?.trim() || "DATABASE_URL";
          const dbUrl =
            item.databaseUrl?.trim() ||
            process.env[dbEnvKey]?.trim() ||
            env.DATABASE_URL;
          map.set(appName, {
            appName,
            displayName: item.displayName?.trim() || appName.toUpperCase(),
            frontendUrl: normalizeOrigin(item.frontendUrl),
            apiUrl: normalizeOrigin(item.apiUrl || env.API_PUBLIC_URL),
            databaseEnvKey: dbEnvKey,
            databaseUrl: dbUrl,
          });
        }
      }
    } catch (err) {
      logger.warn({ err }, "Failed to parse BRANDS_CONFIG JSON env var");
    }
  }

  for (const [key, value] of Object.entries(process.env)) {
    const match =
      /^BRAND_([A-Z0-9_]+)_(DATABASE_URL|NAME|FRONTEND_URL|API_URL)$/i.exec(key);
    if (!match || !value?.trim()) continue;
    const upper = match[1].toUpperCase();
    const appName = normalizeAppName(upper.replace(/_/g, "-"));
    const existing = map.get(appName);
    const dbKey = `BRAND_${upper}_DATABASE_URL`;
    const hasCustomDb = Boolean(process.env[dbKey]?.trim());

    map.set(appName, {
      appName,
      displayName:
        process.env[`BRAND_${upper}_NAME`]?.trim() ||
        existing?.displayName ||
        upper.replace(/_/g, " "),
      frontendUrl: normalizeOrigin(
        process.env[`BRAND_${upper}_FRONTEND_URL`] || existing?.frontendUrl
      ),
      apiUrl: normalizeOrigin(
        process.env[`BRAND_${upper}_API_URL`] ||
          existing?.apiUrl ||
          env.API_PUBLIC_URL
      ),
      databaseEnvKey: hasCustomDb ? dbKey : existing?.databaseEnvKey || "DATABASE_URL",
      databaseUrl:
        process.env[dbKey]?.trim() || existing?.databaseUrl || env.DATABASE_URL,
    });
  }

  return map;
}

const brandStatusCache = new Map<
  string,
  { isActive: boolean; inactiveMessage: string; displayName: string; cachedAt: number }
>();
const CACHE_TTL_MS = 15_000;
let syncedEnvOnce = false;

export function invalidateBrandCache(appName?: string): void {
  if (appName) {
    brandStatusCache.delete(normalizeAppName(appName));
  } else {
    brandStatusCache.clear();
  }
}

export async function syncBrandsFromEnv(): Promise<void> {
  const envBrands = loadBrandsFromEnv();
  for (const def of envBrands.values()) {
    await controlPrisma.brand.upsert({
      where: { appName: def.appName },
      update: {
        frontendUrl: def.frontendUrl,
        apiUrl: def.apiUrl,
        databaseEnvKey: def.databaseEnvKey,
      },
      create: {
        appName: def.appName,
        displayName: def.displayName,
        frontendUrl: def.frontendUrl,
        apiUrl: def.apiUrl,
        databaseEnvKey: def.databaseEnvKey,
        isActive: true,
      },
    });
  }
  syncedEnvOnce = true;
}

export async function resolveBrandContext(rawAppName?: string | null) {
  const envBrands = loadBrandsFromEnv();
  const appName = normalizeAppName(rawAppName || env.DEFAULT_APP_NAME);
  const envDef =
    envBrands.get(appName) ??
    envBrands.get(normalizeAppName(env.DEFAULT_APP_NAME))!;

  if (!syncedEnvOnce) {
    try {
      await syncBrandsFromEnv();
    } catch {
      // Fail open on brand metadata sync if DB is warming up
    }
  }

  const cached = brandStatusCache.get(appName);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return {
      appName,
      displayName: cached.displayName,
      isActive: cached.isActive,
      inactiveMessage: cached.inactiveMessage,
      databaseUrl: envDef.databaseUrl,
      databaseEnvKey: envDef.databaseEnvKey,
    };
  }

  try {
    let row = await controlPrisma.brand.findUnique({ where: { appName } });
    if (!row && envBrands.has(appName)) {
      row = await controlPrisma.brand.upsert({
        where: { appName },
        update: {},
        create: {
          appName,
          displayName: envDef.displayName,
          frontendUrl: envDef.frontendUrl,
          apiUrl: envDef.apiUrl,
          databaseEnvKey: envDef.databaseEnvKey,
          isActive: true,
        },
      });
    }

    const resolved = {
      appName,
      displayName: row?.displayName ?? envDef.displayName,
      isActive: row ? row.isActive : true,
      inactiveMessage:
        row?.inactiveMessage ?? "This storefront is temporarily unavailable.",
      databaseUrl: envDef.databaseUrl,
      databaseEnvKey: envDef.databaseEnvKey,
    };

    brandStatusCache.set(appName, {
      displayName: resolved.displayName,
      isActive: resolved.isActive,
      inactiveMessage: resolved.inactiveMessage,
      cachedAt: Date.now(),
    });
    return resolved;
  } catch {
    return {
      appName,
      displayName: envDef.displayName,
      isActive: true,
      inactiveMessage: "This storefront is temporarily unavailable.",
      databaseUrl: envDef.databaseUrl,
      databaseEnvKey: envDef.databaseEnvKey,
    };
  }
}

export function getEnvBrandOrigins(): string[] {
  const origins: string[] = [];
  for (const b of loadBrandsFromEnv().values()) {
    if (b.frontendUrl) origins.push(b.frontendUrl);
  }
  return origins;
}
