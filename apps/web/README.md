# `apps/web` — CONFIRMA PLANTAO (Next.js + PWA)

Next.js 14 (App Router) frontend. Serves both the marketing site and the authenticated dashboard, and installs as a PWA via `next-pwa`. The mobile app (`apps/mobile`) is a WebView shell pointing at this same surface.

## Quick start

From the repository root:

```bash
pnpm install
docker compose up -d            # Postgres + Redis
pnpm db:migrate && pnpm db:seed
pnpm --filter=web dev           # http://localhost:3002
```

Requires `apps/web/.env.local` — see `apps/web/.env.example`. The API URL is set via `NEXT_PUBLIC_API_URL`.

## Where things live

- `src/app/` — App Router routes (marketing, auth, dashboard, doctor journey).
- `src/components/` — UI primitives (Radix + Tailwind) and feature components.
- `src/lib/`, `src/hooks/`, `src/stores/` — TanStack Query, Zustand, fetch helpers.
- `public/` — PWA manifest, icons, brand assets, hero video.

## Reference

- Repository overview: [root README](../../README.md).
- Architecture and confirmation flow: [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md).
- Contribution conventions: [`CONTRIBUTING.md`](../../CONTRIBUTING.md).
