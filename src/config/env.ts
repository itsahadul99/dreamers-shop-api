import "dotenv/config";
import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    APP_NAME: z.string().default("storefront-api"),

    DATABASE_URL: z
      .string()
      .default(
        "postgresql://postgres:postgres@localhost:5432/arvyn_shop?schema=public"
      ),

    CORS_ORIGINS: z
      .string()
      .default("https://arvynshop.vercel.app,https://dreamersshop.vercel.app"),
    ALLOW_VERCEL_PREVIEWS: z
      .enum(["true", "false"])
      .optional()
      .default("true"),

    JWT_ACCESS_SECRET: z
      .string()
      .min(32)
      .default("dev-only-access-secret-minimum-32-characters-long"),
    JWT_REFRESH_SECRET: z
      .string()
      .min(32)
      .default("dev-only-refresh-secret-minimum-32-characters-long"),
    JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
    JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    COOKIE_SECRET: z
      .string()
      .min(32)
      .default("dev-only-cookie-secret-minimum-32-characters-long"),

    ORDER_RESERVATION_MINUTES: z.coerce.number().int().min(5).max(120).default(15),
    FREE_SHIPPING_THRESHOLD_CENTS: z.coerce.number().int().min(0).default(15000),
    STANDARD_SHIPPING_CENTS: z.coerce.number().int().min(0).default(1200),
    EXPRESS_SHIPPING_CENTS: z.coerce.number().int().min(0).default(2400),

    ADMIN_EMAIL: z.string().email().default("admin@dreamers.studio"),
    ADMIN_PASSWORD: z.string().min(8).default("ChangeMeAdmin!2026"),

    STRIPE_SECRET_KEY: z.string().optional().default(""),
    STRIPE_WEBHOOK_SECRET: z.string().optional().default(""),

    FRONTEND_URL: z
      .string()
      .optional()
      .default("https://arvynshop.vercel.app"),
    STORE_NAME: z.string().optional().default("Arvyn Shop"),
    STORE_SHORT_MARK: z.string().optional().default("ARVYN"),
    STORE_TAGLINE: z.string().optional().default("Heavyweight Streetwear"),
    STORE_COLLECTION_LABEL: z.string().optional().default("Collection 04"),
    SUPPORT_EMAIL: z.string().optional().default("studio@arvyn.shop"),
    LOGO_URL: z.string().optional().default(""),
    BRAND_ACCENT_COLOR: z.string().optional().default("#eb9a3c"),
    BRAND_SECONDARY_COLOR: z.string().optional().default("#4ba3c7"),
    BRAND_PAGE_BG: z.string().optional().default("#f4f3f1"),
    BRAND_INK_COLOR: z.string().optional().default("#121212"),
    BRAND_SOFT_INK_COLOR: z.string().optional().default("#6b6863"),
    HERO_HEADLINE_SMALL: z.string().optional().default("Made for"),
    HERO_HEADLINE_BIG: z.string().optional().default("EVERYDAY"),
    HERO_BADGE_LEFT: z.string().optional().default("520 GSM Heavy Terry"),
    HERO_BADGE_RIGHT: z.string().optional().default("Limited to 120 pieces"),
    FOOTER_BLURB: z
      .string()
      .optional()
      .default(
        "Heavyweight boxy streetwear built for everyday rotation. Limited runs, no restocks."
      ),

    NYLAS_API_KEY: z.string().optional().default(""),
    NYLAS_API_URI: z
      .string()
      .optional()
      .transform((val) =>
        val && val.trim().length > 0 ? val.trim() : "https://api.us.nylas.com"
      ),
    NYLAS_CLIENT_ID: z.string().optional().default(""),
    NYLAS_GRANT_ID: z.string().optional().default(""),
    NYLAS_TRANSACTIONAL_DOMAIN: z.string().optional().default(""),
    NYLAS_WEBHOOK_SECRET: z.string().optional().default(""),
    NYLAS_CALLBACK_URI: z.string().optional().default(""),

    SMTP_HOST: z.string().optional().default(""),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_USER: z.string().optional().default(""),
    SMTP_PASS: z.string().optional().default(""),
    MAIL_FROM: z.string().default("ARVYN SHOP <studio@arvyn.shop>"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      if (data.JWT_ACCESS_SECRET.startsWith("dev-only-")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_ACCESS_SECRET"],
          message: "JWT_ACCESS_SECRET must be set to a strong secret in production",
        });
      }
      if (data.JWT_REFRESH_SECRET.startsWith("dev-only-")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_REFRESH_SECRET"],
          message: "JWT_REFRESH_SECRET must be set to a strong secret in production",
        });
      }
      if (data.COOKIE_SECRET.startsWith("dev-only-")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["COOKIE_SECRET"],
          message: "COOKIE_SECRET must be set to a strong secret in production",
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "❌ Invalid environment variables:",
    parsed.error.flatten().fieldErrors
  );
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === "production",
  isTest: parsed.data.NODE_ENV === "test",
  isDev: parsed.data.NODE_ENV === "development",
  extraCorsOrigins: parsed.data.CORS_ORIGINS.split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean),
};
