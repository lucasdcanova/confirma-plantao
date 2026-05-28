# `api` — CONFIRMA PLANTAO (NestJS 10)

NestJS 10 + Prisma 6 + PostgreSQL backend. Exposes a versioned REST surface under `/api/v1`, a Socket.IO gateway on `/schedules`, and a BullMQ worker for the notification pipeline.

## Quick start

From the repository root:

```bash
pnpm install
docker compose up -d            # Postgres + Redis
pnpm db:generate
pnpm db:migrate && pnpm db:seed
pnpm --filter=api dev           # http://localhost:3001/api/v1
```

Swagger docs (dev only): `http://localhost:3001/api/docs`.

Requires a root `.env` — see `api/.env.example` for the full list (`DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, optional `REDIS_URL`, `FIREBASE_SERVICE_ACCOUNT`, `AWS_*`, `STRIPE_*`).

## Modules

`auth`, `users`, `tenants`, `locations`, `schedules`, `shifts`, `confirmations`, `finances`, `reports`, `subscriptions`, `notifications`, `uploads`.

The `notifications` module is conditionally loaded — it self-registers only when `REDIS_URL` or `REDIS_HOST` is set, so the API boots in degraded mode without Redis.

## Database

Prisma schema: [`prisma/schema.prisma`](./prisma/schema.prisma). Migrations live under `prisma/migrations/`. Seed entry point: `prisma/seed.ts`.

Useful from the root:

```bash
pnpm db:studio    # Prisma Studio
pnpm db:reset     # drop + migrate + seed (dev only)
```

## Tests

```bash
pnpm --filter=api test         # Jest unit
pnpm --filter=api test:e2e     # Jest e2e (requires Postgres + Redis)
```

## Reference

- Repository overview: [root README](../README.md).
- 1-click confirmation flow, notification pipeline, Stripe flow: [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).
- S3 setup: [`docs/aws-s3-setup.md`](../docs/aws-s3-setup.md).
