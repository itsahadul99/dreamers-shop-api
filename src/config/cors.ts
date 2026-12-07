import type { CorsOptions } from "cors";
import { env } from "./env.js";
import { getEnvBrandOrigins } from "./brands.js";
import { AppError } from "../utils/appError.js";

// Accepts ALL localhost / loopback origins on any port (http or https)
const LOCALHOST_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

// Accepts Vercel deployments when ALLOW_VERCEL_PREVIEWS is enabled
const VERCEL_REGEX = /^https:\/\/[a-z0-9-]+(-[a-z0-9-]+)*\.vercel\.app$/i;

export function isOriginAllowed(origin: string | undefined): boolean {
  // Allow non-browser / server-to-server / webhook / curl requests with no Origin header
  if (!origin) return true;

  const normalized = origin.trim().replace(/\/$/, "");
  const frontendNormalized = env.FRONTEND_URL.trim().replace(/\/$/, "");

  if (LOCALHOST_REGEX.test(normalized)) return true;
  if (frontendNormalized && normalized === frontendNormalized) return true;
  if (getEnvBrandOrigins().includes(normalized)) return true;
  if (env.ALLOW_VERCEL_PREVIEWS === "true" && VERCEL_REGEX.test(normalized)) {
    return true;
  }
  if (env.extraCorsOrigins.includes(normalized)) return true;

  return false;
}

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      callback(null, true);
      return;
    }
    callback(
      new AppError(
        403,
        "CORS_FORBIDDEN",
        `Origin "${origin}" is not allowed by ${env.STORE_NAME || "Storefront"} API CORS policy`
      )
    );
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Idempotency-Key",
    "X-Request-Id",
    "X-Guest-Cart-Id",
    "X-App-Name",
  ],
  exposedHeaders: ["X-Request-Id", "RateLimit-Remaining", "RateLimit-Reset"],
  maxAge: 86400,
};
