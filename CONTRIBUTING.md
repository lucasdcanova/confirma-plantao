# Contributing

Thanks for your interest in CONFIRMA PLANTAO. This document covers how to contribute changes back to the repository.

## Stack expectations

- Node.js 20+
- pnpm 10+
- Docker (for local Postgres + Redis via `docker-compose.yml`)

Setup is documented in [README → Setup local](./README.md#setup-local). The monorepo is managed by Turborepo + pnpm workspaces.

## Branching

- `main` — production. Protected. Merges only via PR.
- `develop` — integration branch (when active).
- Feature branches: `feat/<scope>-<short-description>`
- Bug fixes: `fix/<scope>-<short-description>`
- Chore / docs / refactor: `chore/...`, `docs/...`, `refactor/...`

Keep branches short-lived. Rebase onto `main` before opening a PR if it has drifted.

## Commit convention

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

[optional body]

[optional footer]
```

Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `perf`, `test`, `ci`, `build`.

Common scopes: `web`, `mobile`, `api`, `shared`, `prisma`, `ci`, `infra`, `docs`.

Examples:

```
feat(api): add swap-request endpoint for shift exchanges
fix(web): handle 401 from refresh-token race condition
chore(mobile): bump expo to 51.0.39
docs(architecture): document 1-click confirmation flow
```

## Pull requests

- Open against `main` (or `develop` when active).
- Fill in the PR template (`.github/PULL_REQUEST_TEMPLATE.md`).
- Keep PRs small and focused. Multiple concerns ⇒ multiple PRs.
- CI must pass before review: `pnpm lint`, `pnpm test`, `pnpm build`.
- For Prisma schema changes, include the generated migration in the same PR.
- For env var additions, update the relevant `.env.example` file(s).

## Code quality

```bash
pnpm lint      # eslint + next lint across workspaces
pnpm format    # prettier write
pnpm test      # turbo run test (Jest in api)
pnpm build     # turbo run build
```

Per workspace:

```bash
pnpm --filter=api test
pnpm --filter=web build
```

## Security

- Never commit `.env` files, `.p8` keys, `GoogleService-Info.plist`, `google-services.json`, or any secret material. The `.gitignore` blocks these but double-check before pushing.
- Patient data must never appear in fixtures, test data, screenshots or logs.
- If you discover a vulnerability, contact the maintainer privately rather than opening a public issue.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
