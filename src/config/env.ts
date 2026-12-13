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
    /** Flat delivery charges in BDT (taka), not cents. */
    DELIVERY_INSIDE_DHAKA_BDT: z.coerce.number().int().min(0).default(100),
    DELIVERY_OUTSIDE_DHAKA_BDT: z.coerce.number().int().min(0).default(120),

    ADMIN_EMAIL: z.string().email().default("admin@dreamers.studio"),
    ADMIN_PASSWORD: z.string().min(8).default("ChangeMeAdmin!2026"),

    STRIPE_SECRET_KEY: z.string().optional().default(""),
    STRIPE_WEBHOOK_SECRET: z.string().optional().default(""),

    FRONTEND_URL: z
      .string()
      .optional()
      .default("https://arvynshop.vercel.app"),
    API_PUBLIC_URL: z.string().optional().default(""),
    DEFAULT_APP_NAME: z.string().optional().default("arvyn"),
    STORE_NAME: z.string().optional().default("Arvyn Shop"),
    BRANDS_CONFIG: z.string().optional().default(""),
    SUPER_ADMIN_EMAILS: z.string().optional().default(""),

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
  superAdminEmails: (
    parsed.data.SUPER_ADMIN_EMAILS.trim() || parsed.data.ADMIN_EMAIL
  )
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
};
