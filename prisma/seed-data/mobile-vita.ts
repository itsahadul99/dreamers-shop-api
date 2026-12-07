import { Category, PromoType } from "@prisma/client";

/**
 * Mobile Vita (phone showroom) catalog — mirrors the shop's
 * src/brands/mobileVitaCatalog.ts so ids line up between storefront and API.
 *
 * Schema reuse: `Size` enum = storage tier (S=128GB, M=256GB, L=512GB, XL=1TB, XXL=2TB)
 * and `Category` enum is mapped to device classes (the storefront renders its own labels):
 *   JACKETS = Flagship / Ultra / Foldable, HOODIES = Slim 5G  (the "outer" bundle side)
 *   TEES = Audio & Accessories                                  (the "base" bundle side)
 * The cart's 15% bundle discount pairs one base item with one outer item, so every
 * phone + accessory/audio pair is discounted automatically.
 */
export const MV_PRODUCTS = [
  {
    id: "vita-16-pro",
    indexCode: "01",
    specs: { "Display": "6.9″ LTPO OLED · 120Hz", "Chip": "V1 Pro 3nm", "Camera": "48MP + 48MP + 12MP 5x", "Battery": "4,685 mAh · all-day", "Charging": "45W wired · 25W MagSafe", "Weight": "227 g · Grade-5 titanium" },
    name: "Vita 16 Pro Max",
    category: Category.JACKETS,
    categorySingular: "Flagship",
    priceCents: 119900,
    gsm: 120,
    editionTotal: 100,
    editionClaimed: 76,
    tint: "#2563eb",
    tag: "120Hz LTPO · Grade-5 Titanium",
    blurb:
      "6.9-inch Super Retina ProMotion display, aerospace-grade titanium chassis, 5x periscope telephoto optics, and full-day silicon-carbon battery.",
    variants: [
      { id: "vita-cobalt-titanium", name: "Cobalt Titanium", swatch: "#1d4ed8", image: "/img/phones/titan-pro.svg", stageBg: "#e6eefb", stockPerSize: [6, 8, 6, 3, 1] },
      { id: "vita-natural-titanium", name: "Natural Titanium", swatch: "#94a3b8", image: "/img/phones/nova-air.svg", stageBg: "#edf2f7", stockPerSize: [4, 6, 5, 2, 1] },
    ],
  },
  {
    id: "aura-s26-ultra",
    indexCode: "02",
    specs: { "Display": "6.8″ QHD+ AMOLED · 120Hz", "Chip": "Snapdragon flagship 8 Elite", "Camera": "200MP + 50MP + 12MP + 10MP", "Battery": "5,000 mAh", "Charging": "45W wired · 15W wireless", "Weight": "232 g · Titanium frame" },
    name: "Aura S26 Ultra 5G",
    category: Category.JACKETS,
    categorySingular: "Ultra Phone",
    priceCents: 129900,
    gsm: 120,
    editionTotal: 80,
    editionClaimed: 62,
    tint: "#06b6d4",
    tag: "200MP Quad Cam · Embedded Stylus",
    blurb:
      "Anti-reflective Gorilla Armor glass, integrated Bluetooth stylus, Snapdragon flagship silicone, and 100x spatial zoom engine.",
    variants: [
      { id: "aura-obsidian", name: "Obsidian Matte", swatch: "#0f172a", image: "/img/phones/aura-ultra.svg", stageBg: "#e1e9f5", stockPerSize: [5, 6, 5, 3, 1] },
    ],
  },
  {
    id: "apex-fold-ai",
    indexCode: "03",
    specs: { "Display": "8.0″ inner + 6.3″ cover · 120Hz", "Chip": "Tensor-class AI G5", "Camera": "48MP + 10.8MP 5x + 10.5MP", "Battery": "4,650 mAh", "Charging": "30W wired · 15W wireless", "Weight": "243 g · 4.6mm folded thin" },
    name: "Apex Fold Pro AI",
    category: Category.JACKETS,
    categorySingular: "Foldable",
    priceCents: 149900,
    gsm: 120,
    editionTotal: 50,
    editionClaimed: 39,
    tint: "#38bdf8",
    tag: "4.6mm Folded · On-Device AI",
    blurb:
      "Seamless teardrop zero-gap hinge unfolding into an 8-inch workstation tablet, backed by desktop-class thermal vapor cooling.",
    variants: [
      { id: "apex-glacier", name: "Glacier Ceramic", swatch: "#e2e8f0", image: "/img/phones/pixel-fold.svg", stageBg: "#ebf1fa", stockPerSize: [0, 3, 4, 2, 1] },
    ],
  },
  {
    id: "nova-16-air",
    indexCode: "04",
    specs: { "Display": "6.6″ OLED · 120Hz", "Chip": "N1 5nm", "Camera": "48MP + 12MP ultra-wide", "Battery": "3,900 mAh", "Charging": "30W wired · 45W MagSafe", "Weight": "145 g · 5.6mm unibody" },
    name: "Nova 16 Air 5G",
    category: Category.HOODIES,
    categorySingular: "Slim 5G",
    priceCents: 89900,
    gsm: 120,
    editionTotal: 150,
    editionClaimed: 111,
    tint: "#3b82f6",
    tag: "5.6mm Slim · MagSafe Ready",
    blurb:
      "Featherweight anodized aluminum unibody at just 145g, lossless USB-C transfer speeds, and 45W super-fast wireless MagSafe charging.",
    variants: [
      { id: "nova-cobalt", name: "Electric Blue", swatch: "#2563eb", image: "/img/phones/nova-air.svg", stageBg: "#e3ecf9", stockPerSize: [10, 12, 8, 3, 0] },
    ],
  },
  {
    id: "vita-pods-pro",
    indexCode: "05",
    specs: { "Noise cancelling": "48dB adaptive ANC", "Battery": "36 h with case", "Connectivity": "Bluetooth 5.4 · multipoint", "Charging": "USB-C · MagSafe" },
    name: "Vita Pods Pro ANC",
    category: Category.TEES,
    categorySingular: "Audio",
    priceCents: 22900,
    gsm: 48,
    editionTotal: 200,
    editionClaimed: 138,
    tint: "#0ea5e9",
    tag: "48dB ANC · Lossless USB-C",
    blurb:
      "Adaptive spatial noise cancellation with custom planar drivers, multi-point fast switch across phones & laptops, and 36-hour wireless case.",
    variants: [
      { id: "pods-cobalt", name: "Ceramic Cobalt", swatch: "#cbd5e1", image: "/img/phones/audio-pods.svg", stageBg: "#e4edf8", stockPerSize: [30, 20, 10, 5, 2] },
    ],
  },
  {
    id: "vita-gan-65",
    indexCode: "06",
    specs: { "Output": "65W max", "Ports": "2× USB-C", "Size": "Palm-sized · foldable plug", "Safety": "Smart thermal control" },
    name: "Vita GaN 65W Charger",
    category: Category.TEES,
    categorySingular: "Accessory",
    priceCents: 4900,
    gsm: 65,
    editionTotal: 300,
    editionClaimed: 180,
    tint: "#0071e3",
    tag: "65W · 2x USB-C · Foldable",
    blurb:
      "Palm-sized gallium-nitride charger that powers a phone and a laptop at once, with a folding plug and smart thermal control.",
    variants: [
      { id: "gan-white", name: "White", swatch: "#f5f5f7", image: "/img/phones/charger.svg", stageBg: "#f5f5f7", stockPerSize: [60, 40, 20, 10, 5] },
    ],
  },
  {
    id: "vita-magcase",
    indexCode: "07",
    specs: { "Material": "Soft-touch polycarbonate + TPU", "MagSafe": "Embedded magnet ring", "Protection": "3 m drop-tested", "Fits": "Vita 16 Pro Max" },
    name: "Vita MagCase",
    category: Category.TEES,
    categorySingular: "Accessory",
    priceCents: 5900,
    gsm: 30,
    editionTotal: 300,
    editionClaimed: 210,
    tint: "#2997ff",
    tag: "MagSafe · Drop-tested 3m",
    blurb:
      "Precision-molded case with an embedded magnet ring, raised camera bezel and a soft-touch finish that resists fingerprints.",
    variants: [
      { id: "case-midnight", name: "Midnight", swatch: "#1d1d1f", image: "/img/phones/case.svg", stageBg: "#f5f5f7", stockPerSize: [40, 30, 20, 10, 5] },
    ],
  },
];

export const MV_LOOKBOOK = [
  { id: "mv-lb-1", layout: "portrait", slot: "n1", time: "08:00", title: "Unboxing at sunrise", location: "Dhaka Showroom", image: "/img/phones/titan-pro.svg", productId: "vita-16-pro", variantId: "vita-cobalt-titanium", hotspotX: 50, hotspotY: 45, sortOrder: 1 },
  { id: "mv-lb-2", layout: "tall", slot: "n2", time: "12:00", title: "200MP in daylight", location: "Riverside Walk", image: "/img/phones/aura-ultra.svg", productId: "aura-s26-ultra", variantId: "aura-obsidian", hotspotX: 50, hotspotY: 45, sortOrder: 2 },
  { id: "mv-lb-3", layout: "wide", slot: "n3", time: "15:30", title: "Fold open, desk ready", location: "Co-working Loft", image: "/img/phones/pixel-fold.svg", productId: "apex-fold-ai", variantId: "apex-glacier", hotspotX: 50, hotspotY: 45, sortOrder: 3 },
  { id: "mv-lb-4", layout: "portrait", slot: "n4", time: "19:00", title: "Silence on the commute", location: "Metro Line 6", image: "/img/phones/audio-pods.svg", productId: "vita-pods-pro", variantId: "pods-cobalt", hotspotX: 50, hotspotY: 45, sortOrder: 4 },
];

export const MV_PROMOS = [
  { code: "VITA15", description: "15% off Series 26 bundles", type: PromoType.PERCENT, value: 15, minSubtotalCents: 0, maxUses: 500, perUserLimit: 2 },
  { code: "TRADEIN50", description: "$50 off with trade-in", type: PromoType.FIXED_CENTS, value: 5000, minSubtotalCents: 50000, maxUses: 500, perUserLimit: 1 },
  { code: "FREESHIP", description: "Complimentary Express Shipping", type: PromoType.FREE_SHIPPING, value: 0, minSubtotalCents: 0, maxUses: 500, perUserLimit: 2 },
];

/** Intentionally empty: reviews on a live store must come from real customers. */
export const MV_REVIEWS: Array<{
  id: string;
  productId: string;
  authorName: string;
  city: string;
  rating: number;
  quote: string;
  verifiedPurchase: boolean;
}> = [];

export const MV_SETTINGS = {
  storeName: "Mobile Vita",
  freeShippingThresholdCents: 50000,
  standardShippingCents: 1500,
  expressShippingCents: 3000,
};
