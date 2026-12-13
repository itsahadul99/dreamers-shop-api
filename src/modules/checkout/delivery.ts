import { DeliveryZone } from "@prisma/client";

const DHAKA_PATTERN = /dhaka|dacca|ঢাকা/i;

/** BDT per base-currency unit when the store is not itself running in BDT. */
export const FALLBACK_BDT_PER_BASE = 120;

/** Explicit zone wins; otherwise infer from the shipping address text. */
export function resolveDeliveryZone(
  explicitZone: DeliveryZone | undefined,
  shippingAddress?: string
): DeliveryZone {
  if (explicitZone) return explicitZone;
  return shippingAddress && DHAKA_PATTERN.test(shippingAddress)
    ? DeliveryZone.INSIDE_DHAKA
    : DeliveryZone.OUTSIDE_DHAKA;
}

/** Convert a flat BDT (taka) charge into base-currency cents. */
export function bdtToBaseCents(
  bdt: number,
  settings: { currencyCode: string; exchangeRate: number }
): number {
  const bdtPerBase =
    settings.currencyCode === "BDT" && settings.exchangeRate > 0
      ? settings.exchangeRate
      : FALLBACK_BDT_PER_BASE;
  return Math.round((bdt * 100) / bdtPerBase);
}

export function computeDeliveryCharge(
  explicitZone: DeliveryZone | undefined,
  shippingAddress: string | undefined,
  settings: {
    currencyCode: string;
    exchangeRate: number;
    deliveryInsideDhakaBdt: number;
    deliveryOutsideDhakaBdt: number;
  }
): { zone: DeliveryZone; cents: number } {
  const zone = resolveDeliveryZone(explicitZone, shippingAddress);
  const bdt =
    zone === DeliveryZone.INSIDE_DHAKA
      ? settings.deliveryInsideDhakaBdt
      : settings.deliveryOutsideDhakaBdt;
  return { zone, cents: bdtToBaseCents(bdt, settings) };
}
