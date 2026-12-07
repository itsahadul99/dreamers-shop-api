import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { centsToDollars } from "../../utils/money.js";
import type { StoreSettingsDto, SupportedCurrency } from "./settings.types.js";

export const SUPPORTED_CURRENCIES: readonly SupportedCurrency[] = [
  { code: "USD", symbol: "$", locale: "en-US", label: "US Dollar", defaultRate: 1 },
  { code: "BDT", symbol: "৳", locale: "en-BD", label: "Bangladeshi Taka", defaultRate: 120 },
  { code: "EUR", symbol: "€", locale: "de-DE", label: "Euro", defaultRate: 0.92 },
  { code: "GBP", symbol: "£", locale: "en-GB", label: "British Pound", defaultRate: 0.79 },
  { code: "CAD", symbol: "CA$", locale: "en-CA", label: "Canadian Dollar", defaultRate: 1.38 },
  { code: "AUD", symbol: "A$", locale: "en-AU", label: "Australian Dollar", defaultRate: 1.54 },
] as const;

export async function getOrCreateStoreSettings() {
  return prisma.storeSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      storeName: env.STORE_NAME || "ARVYN SHOP",
      shortMark: env.STORE_SHORT_MARK || "ARVYN",
      tagline: env.STORE_TAGLINE || "Heavyweight Streetwear",
      collectionLabel: env.STORE_COLLECTION_LABEL || "Collection 04",
      supportEmail: env.SUPPORT_EMAIL || "studio@arvyn.shop",
      logoUrl: env.LOGO_URL || null,
      brandAccent: env.BRAND_ACCENT_COLOR || "#eb9a3c",
      brandSecondary: env.BRAND_SECONDARY_COLOR || "#4ba3c7",
      brandPageBg: env.BRAND_PAGE_BG || "#f4f3f1",
      brandInk: env.BRAND_INK_COLOR || "#121212",
      brandSoftInk: env.BRAND_SOFT_INK_COLOR || "#6b6863",
      heroHeadlineSmall: env.HERO_HEADLINE_SMALL || "Made for",
      heroHeadlineBig: env.HERO_HEADLINE_BIG || "EVERYDAY",
      heroBadgeLeft: env.HERO_BADGE_LEFT || "520 GSM Heavy Terry",
      heroBadgeRight: env.HERO_BADGE_RIGHT || "Limited to 120 pieces",
      footerBlurb:
        env.FOOTER_BLURB ||
        "Heavyweight boxy streetwear built for everyday rotation. Limited runs, no restocks.",
      currencyCode: "USD",
      currencySymbol: "$",
      currencyLocale: "en-US",
      exchangeRate: 1.0,
      freeShippingThresholdCents: env.FREE_SHIPPING_THRESHOLD_CENTS,
      standardShippingCents: env.STANDARD_SHIPPING_CENTS,
      expressShippingCents: env.EXPRESS_SHIPPING_CENTS,
      signupBonusCents: 0,
    },
  });
}

export const settingsService = {
  async getPublicSettings(): Promise<StoreSettingsDto> {
    const s = await getOrCreateStoreSettings();
    return {
      storeName: s.storeName,
      shortMark: s.shortMark,
      tagline: s.tagline,
      collectionLabel: s.collectionLabel,
      supportEmail: s.supportEmail,
      logoUrl: s.logoUrl,
      brandAccent: s.brandAccent,
      brandSecondary: s.brandSecondary,
      brandPageBg: s.brandPageBg,
      brandInk: s.brandInk,
      brandSoftInk: s.brandSoftInk,
      heroHeadlineSmall: s.heroHeadlineSmall,
      heroHeadlineBig: s.heroHeadlineBig,
      heroBadgeLeft: s.heroBadgeLeft,
      heroBadgeRight: s.heroBadgeRight,
      footerBlurb: s.footerBlurb,
      currencyCode: s.currencyCode,
      currencySymbol: s.currencySymbol,
      currencyLocale: s.currencyLocale,
      exchangeRate: s.exchangeRate,
      freeShippingThresholdCents: s.freeShippingThresholdCents,
      freeShippingThreshold: centsToDollars(s.freeShippingThresholdCents),
      standardShippingCents: s.standardShippingCents,
      standardShipping: centsToDollars(s.standardShippingCents),
      expressShippingCents: s.expressShippingCents,
      expressShipping: centsToDollars(s.expressShippingCents),
      signupBonusCents: s.signupBonusCents,
      signupBonus: centsToDollars(s.signupBonusCents),
      supportedCurrencies: SUPPORTED_CURRENCIES,
    };
  },
};
