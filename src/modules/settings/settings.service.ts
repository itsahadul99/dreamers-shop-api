import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { centsToDollars } from "../../utils/money.js";
import type { ResolvedBrandInfo } from "../../middleware/brandContext.js";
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
      storeName: env.STORE_NAME || "Arvyn Shop",
      currencyCode: "USD",
      currencySymbol: "$",
      currencyLocale: "en-US",
      exchangeRate: 1.0,
      freeShippingThresholdCents: env.FREE_SHIPPING_THRESHOLD_CENTS,
      standardShippingCents: env.STANDARD_SHIPPING_CENTS,
      expressShippingCents: env.EXPRESS_SHIPPING_CENTS,
      deliveryInsideDhakaBdt: env.DELIVERY_INSIDE_DHAKA_BDT,
      deliveryOutsideDhakaBdt: env.DELIVERY_OUTSIDE_DHAKA_BDT,
      signupBonusCents: 0,
    },
  });
}

export const settingsService = {
  async getPublicSettings(brand?: ResolvedBrandInfo): Promise<StoreSettingsDto> {
    const s = await getOrCreateStoreSettings();
    return {
      storeName: brand?.displayName || s.storeName,
      appName: brand?.appName || env.DEFAULT_APP_NAME,
      brandActive: brand ? brand.isActive : true,
      brandInactiveMessage:
        brand?.inactiveMessage || "This storefront is temporarily unavailable.",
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
      deliveryInsideDhakaBdt: s.deliveryInsideDhakaBdt,
      deliveryOutsideDhakaBdt: s.deliveryOutsideDhakaBdt,
      signupBonusCents: s.signupBonusCents,
      signupBonus: centsToDollars(s.signupBonusCents),
      supportedCurrencies: SUPPORTED_CURRENCIES,
    };
  },
};
