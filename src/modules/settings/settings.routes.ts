import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { centsToDollars } from "../../utils/money.js";

export const settingsRouter = Router();

export const SUPPORTED_CURRENCIES = [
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
      storeName: "Dreamers Shop",
      currencyCode: "USD",
      currencySymbol: "$",
      currencyLocale: "en-US",
      exchangeRate: 1.0,
      freeShippingThresholdCents: 15000,
      standardShippingCents: 1200,
      expressShippingCents: 2400,
      signupBonusCents: 0,
    },
  });
}

/**
 * GET /api/v1/settings
 * Public store configuration (active currency, exchange rate, shipping thresholds).
 */
settingsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const s = await getOrCreateStoreSettings();
    res.status(200).json({
      success: true,
      data: {
        settings: {
          storeName: s.storeName,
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
        },
      },
    });
  })
);
