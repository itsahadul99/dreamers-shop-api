# Dreamers Shop API

Production **Express.js + TypeScript + PostgreSQL/Prisma** backend for [dreamersshop.vercel.app](https://dreamersshop.vercel.app/).

## Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment
cp .env.example .env
# Update DATABASE_URL with your PostgreSQL (Neon / Supabase / Local) connection string

# 3. Generate Prisma Client & run initial migration
pnpm prisma:generate
pnpm prisma:migrate

# 4. Seed Capsule 04 products, variants, SKUs, lookbook, reviews & promo codes
pnpm prisma:seed

# 5. Run development server (port 4000)
pnpm dev
```

## Multi-brand (SaaS) seeding

Each brand has its own database (`BRAND_<APP>_DATABASE_URL`) and is selected per request via `X-App-Name`.
Designs/colors live in the storefront (`NEXT_PUBLIC_APP_NAME`); catalogs live here:

```bash
pnpm prisma:seed                          # Arvyn (fashion) -> DATABASE_URL
SEED_BRAND=mobile-vita pnpm prisma:seed   # Mobile Vita (phones) -> BRAND_MOBILE_VITA_DATABASE_URL
```

Mobile Vita reuses the `Size` enum as storage tiers (S=128GB … XXL=2TB). Data: `prisma/seed-data/mobile-vita.ts`.

## Scripts

- `pnpm dev` — Start hot-reloading Express server (`tsx watch`)
- `pnpm build` — Compile TypeScript to `dist/`
- `pnpm start` — Run compiled production server
- `pnpm typecheck` — Strict TypeScript check
- `pnpm test` — Run Vitest + Supertest suite
- `pnpm prisma:validate` — Validate Prisma schema
- `pnpm prisma:generate` — Generate Prisma client

## CORS Policy

- Allows **all `localhost` / `127.0.0.1` / `[::1]` origins** on any port
- Allows `https://dreamersshop.vercel.app` and Vercel preview URLs
- Allows any extra comma-separated origins configured in `CORS_ORIGINS`

## Health Endpoints

- `GET /health` — Lightweight liveness check
- `GET /ready` — PostgreSQL readiness check
