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
