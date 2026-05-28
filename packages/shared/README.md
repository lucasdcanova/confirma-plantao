# `@agendaplantao/shared`

Internal workspace package consumed by `apps/web` and `api` via `workspace:*`. Holds the domain types and constants that must agree on both sides of the wire.

## Exports

- `.` — re-exports of `./types` and `./constants`.
- `./types` — domain models: `user`, `organization`, `schedule`, `notification`.
- `./constants` — plan tiers and shared enums.

This package ships TypeScript sources directly (`main`/`types` point at `src/index.ts`). There is no build step — consumers pick it up through `tsconfig` paths and `transpilePackages` (Next.js) or `ts-node` (NestJS).

## Reference

- Repository overview: [root README](../../README.md).
- Architecture: [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md).
