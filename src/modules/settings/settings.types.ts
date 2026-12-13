export interface SupportedCurrency {
  code: string;
  symbol: string;
  locale: string;
  label: string;
  defaultRate: number;
}

export interface StoreSettingsDto {
  storeName: string;
  brandActive: boolean;
  brandInactiveMessage: string;
  appName: string;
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
  deliveryInsideDhakaBdt: number;
  deliveryOutsideDhakaBdt: number;
  signupBonusCents: number;
  signupBonus: number;
  supportedCurrencies: readonly SupportedCurrency[];
}
