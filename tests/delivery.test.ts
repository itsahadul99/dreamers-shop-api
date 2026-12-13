import { DeliveryZone } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  bdtToBaseCents,
  computeDeliveryCharge,
  resolveDeliveryZone,
} from "../src/modules/checkout/delivery.js";

const usdStore = {
  currencyCode: "USD",
  exchangeRate: 1,
  deliveryInsideDhakaBdt: 100,
  deliveryOutsideDhakaBdt: 120,
};
const bdtStore = { ...usdStore, currencyCode: "BDT", exchangeRate: 120 };

describe("delivery zone", () => {
  it("honours an explicit zone", () => {
    expect(resolveDeliveryZone(DeliveryZone.INSIDE_DHAKA, "Chattogram")).toBe(
      DeliveryZone.INSIDE_DHAKA
    );
  });
  it("detects Dhaka from the address", () => {
    expect(resolveDeliveryZone(undefined, "House 14, Banani, Dhaka 1213")).toBe(
      DeliveryZone.INSIDE_DHAKA
    );
    expect(resolveDeliveryZone(undefined, "Zindabazar, Sylhet")).toBe(
      DeliveryZone.OUTSIDE_DHAKA
    );
  });
  it("defaults to outside Dhaka without any address", () => {
    expect(resolveDeliveryZone(undefined)).toBe(DeliveryZone.OUTSIDE_DHAKA);
  });
});

describe("delivery charge", () => {
  it("charges 100 inside and 120 outside Dhaka (BDT store, rate 120)", () => {
    expect(computeDeliveryCharge(DeliveryZone.INSIDE_DHAKA, undefined, bdtStore).cents).toBe(83);
    expect(computeDeliveryCharge(DeliveryZone.OUTSIDE_DHAKA, undefined, bdtStore).cents).toBe(100);
  });
  it("uses the fallback BDT rate for non-BDT stores", () => {
    expect(bdtToBaseCents(120, usdStore)).toBe(100);
  });
  it("outside is always more than inside", () => {
    const inside = computeDeliveryCharge(DeliveryZone.INSIDE_DHAKA, undefined, usdStore).cents;
    const outside = computeDeliveryCharge(DeliveryZone.OUTSIDE_DHAKA, undefined, usdStore).cents;
    expect(outside).toBeGreaterThan(inside);
  });
});
