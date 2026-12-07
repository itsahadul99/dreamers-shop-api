import "dotenv/config";
import argon2 from "argon2";
import {
  Category,
  MemberTier,
  PrismaClient,
  PromoType,
  Role,
  Size,
} from "@prisma/client";

import {
  MV_LOOKBOOK,
  MV_PRODUCTS,
  MV_PROMOS,
  MV_REVIEWS,
  MV_SETTINGS,
} from "./seed-data/mobile-vita.js";

/**
 * Brand-aware seeding. Run once per brand database:
 *   pnpm prisma:seed                         -> arvyn (fashion) into DATABASE_URL
 *   SEED_BRAND=mobile-vita pnpm prisma:seed  -> phones into BRAND_MOBILE_VITA_DATABASE_URL
 */
const SEED_BRAND = (process.env.SEED_BRAND || process.env.DEFAULT_APP_NAME || "arvyn")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9_-]/g, "");
const IS_MOBILE_VITA = SEED_BRAND === "mobile-vita" || SEED_BRAND === "mobilevita";
const brandDbKey = `BRAND_${SEED_BRAND.toUpperCase().replace(/-/g, "_")}_DATABASE_URL`;
const brandDbUrl =
  SEED_BRAND === "arvyn" ? undefined : process.env[brandDbKey]?.trim();

if (SEED_BRAND !== "arvyn" && !brandDbUrl) {
  throw new Error(`SEED_BRAND=${SEED_BRAND} requires ${brandDbKey} to be set.`);
}

const prisma = new PrismaClient(
  brandDbUrl ? { datasources: { db: { url: brandDbUrl } } } : undefined
);

const SIZES: Size[] = [Size.S, Size.M, Size.L, Size.XL, Size.XXL];

const SEED_PRODUCTS = [
  {
    id: "heavy-crewneck",
    indexCode: "01",
    name: "Cloudweight Crew",
    category: Category.CREWNECKS,
    categorySingular: "Crewneck",
    priceCents: 8800,
    gsm: 520,
    editionTotal: 120,
    editionClaimed: 101,
    tint: "#e8642a",
    tag: "520 GSM · Garment-dyed",
    blurb:
      "Knitted from 520 GSM loopback French terry that holds a sculptural boxy drape. Dropped shoulders, double-rib collar, and enzyme washed so it feels broken-in from hour one.",
    variants: [
      {
        id: "crewneck-chalk",
        name: "Chalk",
        swatch: "#f3f1ec",
        image: "/img/crew-chalk.webp",
        stageBg: "#f2efe9",
        stockPerSize: [2, 4, 4, 2, 1],
      },
      {
        id: "crewneck-tomato",
        name: "Persimmon",
        swatch: "#d9432f",
        image: "/img/crew-tomato.webp",
        stageBg: "#f6e7e1",
        stockPerSize: [1, 2, 2, 1, 1],
      },
      {
        id: "crewneck-sky",
        name: "Lucid Sky",
        swatch: "#7db7ea",
        image: "/img/crew-sky.webp",
        stageBg: "#e6eff6",
        stockPerSize: [1, 2, 2, 1, 1],
      },
    ],
  },
  {
    id: "everyday-hoodie",
    indexCode: "02",
    name: "Cobalt Dream Hoodie",
    category: Category.HOODIES,
    categorySingular: "Hoodie",
    priceCents: 9600,
    gsm: 540,
    editionTotal: 120,
    editionClaimed: 106,
    tint: "#f2a17e",
    tag: "540 GSM · Signature Fit",
    blurb:
      "Our flagship heavyweight pullover: structured self-lined double hood that never collapses, zero-drawcord clean neckline, and deep reinforced rib cuffs.",
    variants: [
      {
        id: "hoodie-cobalt",
        name: "Cobalt",
        swatch: "#1d3fae",
        image: "/img/hoodie-cobalt.webp",
        stockPerSize: [2, 3, 4, 2, 1],
      },
      {
        id: "hoodie-sky",
        name: "Glacier",
        swatch: "#7db7ea",
        image: "/img/hoodie-sky.webp",
        stockPerSize: [1, 2, 2, 1, 1],
      },
    ],
  },
  {
    id: "washed-tee",
    indexCode: "03",
    name: "Sunwashed Box Tee",
    category: Category.TEES,
    categorySingular: "Tee",
    priceCents: 4800,
    gsm: 310,
    editionTotal: 150,
    editionClaimed: 118,
    tint: "#efa82a",
    tag: "310 GSM · Combed Jersey",
    blurb:
      "Substantial 310 GSM dry-hand cotton jersey cut slightly cropped and wide. Built with a 3cm collar rib that refuses to curl, sun-faded in small dye baths.",
    variants: [
      {
        id: "tee-bone",
        name: "Bone",
        swatch: "#ede6d6",
        image: "/img/tee-bone.webp",
        stockPerSize: [5, 8, 9, 6, 4],
      },
    ],
  },
  {
    id: "fleece-set",
    indexCode: "04",
    name: "Drift Fleece Set",
    category: Category.HOODIES,
    categorySingular: "Two-Piece",
    priceCents: 14000,
    gsm: 460,
    editionTotal: 80,
    editionClaimed: 71,
    tint: "#7cb9e2",
    tag: "460 GSM · Matching Set",
    blurb:
      "Plush brushed quarter-zip fleece paired with relaxed open-hem lounge trousers. Engineered for red-eye flights, slow studio mornings, and crisp evenings.",
    variants: [
      {
        id: "fleece-cream",
        name: "Oat Cream",
        swatch: "#f2ece1",
        image: "/img/fleece-cream.webp",
        stockPerSize: [1, 3, 3, 1, 1],
      },
    ],
  },
  {
    id: "back-logo-hoodie",
    indexCode: "05",
    name: "Nocturne Emblem Hoodie",
    category: Category.HOODIES,
    categorySingular: "Hoodie",
    priceCents: 9800,
    gsm: 520,
    editionTotal: 100,
    editionClaimed: 89,
    tint: "#f19a68",
    tag: "520 GSM · Pigment Dyed",
    blurb:
      "Charcoal pigment-dyed heavy fleece finished with tonal chain-stitch Dreamers embroidery across the upper shoulders. High-contrast vintage seam fades from day one.",
    variants: [
      {
        id: "back-hoodie-ink",
        name: "Washed Ink",
        swatch: "#232325",
        image: "/img/hoodie-ink.webp",
        stockPerSize: [2, 3, 3, 2, 1],
      },
    ],
  },
  {
    id: "varsity-jacket",
    indexCode: "06",
    name: "Atelier Sand Varsity",
    category: Category.JACKETS,
    categorySingular: "Jacket",
    priceCents: 18000,
    gsm: 620,
    editionTotal: 60,
    editionClaimed: 54,
    tint: "#bb93d8",
    tag: "620 GSM · Numbered / 60",
    blurb:
      "Heavyweight melton wool body matched with buttery cream sleeves, diamond-quilted satin lining, and custom striped knit trim. Individually numbered inside the pocket.",
    variants: [
      {
        id: "varsity-sand",
        name: "Sand & Cream",
        swatch: "#d6c4ab",
        image: "/img/varsity-sand.webp",
        stockPerSize: [1, 2, 2, 1, 0],
      },
    ],
  },
  {
    id: "cord-hoodie",
    indexCode: "07",
    name: "Wale Cord Hoodie",
    category: Category.HOODIES,
    categorySingular: "Hoodie",
    priceCents: 10400,
    gsm: 500,
    editionTotal: 100,
    editionClaimed: 83,
    tint: "#ef8a4a",
    tag: "500 GSM · Ribbed Knit",
    blurb:
      "Tactile wide-wale cotton knit with chunky braided drawcords and triple-stitched seams. Bridges the sweet spot between a heavy hoodie and a workwear overshirt.",
    variants: [
      {
        id: "cord-hoodie-ink",
        name: "Obsidian",
        swatch: "#1c1d20",
        image: "/img/cord-hoodie.webp",
        stockPerSize: [2, 5, 5, 3, 2],
      },
    ],
  },
];

const SEED_LOOKBOOK = [
  {
    id: "lb-1",
    layout: "portrait",
    slot: "n1",
    time: "09:00",
    title: "Slow spin & espresso",
    location: "Eastside Laundromat",
    image: "/img/lookbook/lb-laundromat.webp",
    productId: "heavy-crewneck",
    variantId: "crewneck-chalk",
    hotspotX: 46,
    hotspotY: 42,
    sortOrder: 1,
  },
  {
    id: "lb-2",
    layout: "tall",
    slot: "n2",
    time: "11:30",
    title: "Above the noise",
    location: "Studio Rooftop",
    image: "/img/lookbook/lb-rooftop.webp",
    productId: "everyday-hoodie",
    variantId: "hoodie-cobalt",
    hotspotX: 52,
    hotspotY: 44,
    sortOrder: 2,
  },
  {
    id: "lb-3",
    layout: "wide",
    slot: "n3",
    time: "14:00",
    title: "Half-court daylight",
    location: "Canal Courts",
    image: "/img/lookbook/lb-court.webp",
    productId: "back-logo-hoodie",
    variantId: "back-hoodie-ink",
    hotspotX: 50,
    hotspotY: 42,
    sortOrder: 3,
  },
  {
    id: "lb-4",
    layout: "portrait",
    slot: "n4",
    time: "16:30",
    title: "Golden concrete",
    location: "Riverside Bowl",
    image: "/img/lookbook/lb-skate.webp",
    productId: "fleece-set",
    variantId: "fleece-cream",
    hotspotX: 48,
    hotspotY: 44,
    sortOrder: 4,
  },
];

const SEED_PROMOS = [
  {
    code: "LUCID15",
    description: "15% off Capsule 04 orders",
    type: PromoType.PERCENT,
    value: 15,
    minSubtotalCents: 0,
    maxUses: 500,
    perUserLimit: 2,
  },
  {
    code: "DREAMERS10",
    description: "10% off your order",
    type: PromoType.PERCENT,
    value: 10,
    minSubtotalCents: 0,
    maxUses: 1000,
    perUserLimit: 3,
  },
  {
    code: "FREESHIP",
    description: "Complimentary Express Air Shipping",
    type: PromoType.FREE_SHIPPING,
    value: 0,
    minSubtotalCents: 0,
    maxUses: 500,
    perUserLimit: 2,
  },
];

const SEED_REVIEWS = [
  {
    id: "rev-1",
    productId: "heavy-crewneck",
    authorName: "Amina H.",
    city: "Dhaka",
    rating: 5,
    quote:
      "520 GSM is no joke — the collar stays crisp and the boxy shoulder drop makes every outfit look styled effortlessly.",
    verifiedPurchase: true,
  },
  {
    id: "rev-2",
    productId: "everyday-hoodie",
    authorName: "Lucas M.",
    city: "Tokyo",
    rating: 5,
    quote:
      "That Cobalt dye hits different in daylight. Zero drawcords, structured hood — easily the best hoodie in my rotation.",
    verifiedPurchase: true,
  },
  {
    id: "rev-3",
    productId: "varsity-jacket",
    authorName: "Sora K.",
    city: "Seoul",
    rating: 5,
    quote:
      "Number 18 of 60 arrived in a cotton dust bag. The wool weight and quilted lining feel like a heritage archive piece.",
    verifiedPurchase: true,
  },
  {
    id: "rev-4",
    productId: "fleece-set",
    authorName: "Nadia B.",
    city: "London",
    rating: 5,
    quote:
      "Wore the Oat Cream set on a 10-hour flight and straight to coffee after landing. Softest fleece I own.",
    verifiedPurchase: true,
  },
];

interface SeedVariant {
  id: string;
  name: string;
  swatch: string;
  image: string;
  stageBg?: string;
  stockPerSize: number[];
}
type SeedProduct = Omit<(typeof SEED_PRODUCTS)[number], "variants"> & {
  variants: SeedVariant[];
  specs?: Record<string, string>;
};
const ACTIVE_PRODUCTS: SeedProduct[] = IS_MOBILE_VITA ? MV_PRODUCTS : SEED_PRODUCTS;
const ACTIVE_LOOKBOOK = IS_MOBILE_VITA ? MV_LOOKBOOK : SEED_LOOKBOOK;
const ACTIVE_PROMOS = IS_MOBILE_VITA ? MV_PROMOS : SEED_PROMOS;
const ACTIVE_REVIEWS = IS_MOBILE_VITA ? MV_REVIEWS : SEED_REVIEWS;
const SKU_PREFIX = IS_MOBILE_VITA ? "MV" : "DRM";

async function main() {
  console.log(`🌱 Seeding "${SEED_BRAND}" brand database...`);

  // 1. Seed Products, Variants, and Per-Size SKUs
  for (let pIdx = 0; pIdx < ACTIVE_PRODUCTS.length; pIdx++) {
    const prod = ACTIVE_PRODUCTS[pIdx];
    await prisma.product.upsert({
      where: { id: prod.id },
      update: {
        indexCode: prod.indexCode,
        name: prod.name,
        category: prod.category,
        categorySingular: prod.categorySingular,
        priceCents: prod.priceCents,
        gsm: prod.gsm,
        editionTotal: prod.editionTotal,
        tint: prod.tint,
        tag: prod.tag,
        blurb: prod.blurb,
        specs: prod.specs,
      },
      create: {
        id: prod.id,
        indexCode: prod.indexCode,
        name: prod.name,
        category: prod.category,
        categorySingular: prod.categorySingular,
        priceCents: prod.priceCents,
        gsm: prod.gsm,
        editionTotal: prod.editionTotal,
        editionClaimed: prod.editionClaimed,
        tint: prod.tint,
        tag: prod.tag,
        blurb: prod.blurb,
        specs: prod.specs,
        showOnRack: pIdx < 5,
      },
    });

    for (let vIdx = 0; vIdx < prod.variants.length; vIdx++) {
      const v = prod.variants[vIdx];
      await prisma.productVariant.upsert({
        where: { id: v.id },
        update: {
          name: v.name,
          swatch: v.swatch,
          image: v.image,
          stageBg: v.stageBg ?? null,
          sortOrder: vIdx,
        },
        create: {
          id: v.id,
          productId: prod.id,
          name: v.name,
          swatch: v.swatch,
          image: v.image,
          stageBg: v.stageBg ?? null,
          sortOrder: vIdx,
        },
      });

      for (let sIdx = 0; sIdx < SIZES.length; sIdx++) {
        const size = SIZES[sIdx];
        const skuCode = `${SKU_PREFIX}-${prod.indexCode}-${v.id.toUpperCase()}-${size}`;
        await prisma.productSku.upsert({
          where: { variantId_size: { variantId: v.id, size } },
          update: {},
          create: {
            variantId: v.id,
            size,
            skuCode,
            stock: v.stockPerSize[sIdx] ?? 2,
          },
        });
      }
    }
  }

  // 2. Seed Lookbook
  for (const shot of ACTIVE_LOOKBOOK) {
    await prisma.lookbookShot.upsert({
      where: { id: shot.id },
      update: shot,
      create: shot,
    });
  }

  // 3. Seed Promo Codes
  for (const promo of ACTIVE_PROMOS) {
    await prisma.promoCode.upsert({
      where: { code: promo.code },
      update: {
        description: promo.description,
        type: promo.type,
        value: promo.value,
        isActive: true,
      },
      create: promo,
    });
  }

  // 4. Seed Reviews
  for (const rev of ACTIVE_REVIEWS) {
    await prisma.review.upsert({
      where: { id: rev.id },
      update: {},
      create: rev,
    });
  }

  // 5. Seed Admin User
  const adminEmail = (
    (IS_MOBILE_VITA && process.env.BRAND_MOBILE_VITA_ADMIN_EMAIL) ||
    process.env.ADMIN_EMAIL ||
    "admin@arvyn.studio"
  ).toLowerCase();
  const adminPassword =
    (IS_MOBILE_VITA && process.env.BRAND_MOBILE_VITA_ADMIN_PASSWORD) ||
    process.env.ADMIN_PASSWORD ||
    "ChangeMeAdmin!2026";
  if (adminPassword === "ChangeMeAdmin!2026" && SEED_BRAND !== "arvyn") {
    throw new Error(
      "Refusing to seed a hosted brand database with the default admin password. Set BRAND_" +
        SEED_BRAND.toUpperCase().replace(/-/g, "_") +
        "_ADMIN_PASSWORD."
    );
  }
  const passwordHash = await argon2.hash(adminPassword);
  const storeName = IS_MOBILE_VITA
    ? MV_SETTINGS.storeName
    : process.env.STORE_NAME || "ARVYN SHOP";
  const shortMark = IS_MOBILE_VITA
    ? "MOBILEVITA"
    : process.env.STORE_SHORT_MARK || "ARVYN";
  const adminHandle = `@${shortMark.toLowerCase().replace(/[^a-z0-9]/g, "") || "store"}.admin`;

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash,
      name: `${storeName} Admin`,
      handle: adminHandle,
      role: Role.ADMIN,
      tier: MemberTier.FOUNDING_DREAMER,
      storeCreditCents: 0,
      emailVerified: true,
    },
  });

  // 6. Seed Default Store Settings (currency & shipping configurable by Admin)
  await prisma.storeSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      storeName,
      currencyCode: "USD",
      currencySymbol: "$",
      currencyLocale: "en-US",
      exchangeRate: 1.0,
      freeShippingThresholdCents: IS_MOBILE_VITA
        ? MV_SETTINGS.freeShippingThresholdCents
        : 15000,
      standardShippingCents: IS_MOBILE_VITA ? MV_SETTINGS.standardShippingCents : 1200,
      expressShippingCents: IS_MOBILE_VITA ? MV_SETTINGS.expressShippingCents : 2400,
      signupBonusCents: 0,
    },
  });

  // 7. Seed Default Active Brand Registry Entries (matches DEFAULT_APP_NAME + demo Mobile Vita)
  const defaultAppName = (process.env.DEFAULT_APP_NAME || "arvyn")
    .trim()
    .toLowerCase();
  await prisma.brand.upsert({
    where: { appName: defaultAppName },
    update: {},
    create: {
      appName: defaultAppName,
      displayName: storeName,
      frontendUrl: process.env.FRONTEND_URL || "https://arvynshop.vercel.app",
      apiUrl: process.env.API_PUBLIC_URL || "",
      databaseEnvKey: "DATABASE_URL",
      isActive: true,
    },
  });

  await prisma.brand.upsert({
    where: { appName: "mobile-vita" },
    update: {},
    create: {
      appName: "mobile-vita",
      displayName: process.env.BRAND_MOBILE_VITA_NAME || "Mobile Vita",
      frontendUrl:
        process.env.BRAND_MOBILE_VITA_FRONTEND_URL ||
        "https://mobilevita.vercel.app",
      apiUrl: process.env.BRAND_MOBILE_VITA_API_URL || process.env.API_PUBLIC_URL || "",
      databaseEnvKey: process.env.BRAND_MOBILE_VITA_DATABASE_URL
        ? "BRAND_MOBILE_VITA_DATABASE_URL"
        : "DATABASE_URL",
      isActive: true,
    },
  });

  console.log("✅ Seed completed successfully!");
}

main()
  .catch((err) => {
    console.error("❌ Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
