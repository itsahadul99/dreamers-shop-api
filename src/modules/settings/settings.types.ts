export interface SupportedCurrency {
  code: string;
  symbol: string;
  locale: string;
  label: string;
  defaultRate: number;
}

export interface StoreSettingsDto {
  storeName: string;
  shortMark: string;
  tagline: string;
  collectionLabel: string;
  supportEmail: string;
  logoUrl: string | null;
  brandAccent: string;
  brandSecondary: string;
  brandPageBg: string;
  brandInk: string;
  brandSoftInk: string;
  heroHeadlineSmall: string;
  heroHeadlineBig: string;
  heroBadgeLeft: string;
  heroBadgeRight: string;
  footerBlurb: string;
  currencyCode: string;
  currencySymbol: string;
  currencyLocale: string;
  exchangeRate: number;
  freeShippingThresholdCents: number;
  freeShippingThreshold: number;
  standardShippingCents: number;
  standardShipping: number;
  expressShippingCents: number;
  expressShipping: number;
  signupBonusCents: number;
  signupBonus: number;
  supportedCurrencies: readonly SupportedCurrency[];
}
