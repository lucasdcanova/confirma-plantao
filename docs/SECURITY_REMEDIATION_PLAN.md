# Security Remediation Plan

Living document tracking known hardening gaps and the planned fix. Nothing here is exploited in production today, but each item is worth closing before scaling.

Status legend: `open` (not started) · `planned` (scheduled) · `mitigated` (workaround in place) · `done` (fix merged).

## 1. Non-`HttpException` error message echoed to client

- **Where**: `api/src/shared/filters/http-exception.filter.ts`, lines 30–33.
- **Behavior**: when an unknown `Error` is caught (i.e. not a Nest `HttpException`), the response body includes the raw `exception.message`. Stack is logged server-side only, but a thrown `Error("Prisma constraint XYZ on column refresh_token.token")` would leak schema / internal details.
- **Risk**: low-to-medium information disclosure. Useful to attackers fingerprinting Prisma / Postgres errors.
- **Status**: open.
- **Fix**: in the `else if (exception instanceof Error)` branch, set `message = 'Internal server error'` (and `code = 'INTERNAL_ERROR'`) in `production`; keep `exception.message` only when `process.env.NODE_ENV !== 'production'`. Continue logging the full stack via `this.logger.error`.

## 2. `postinstall` `sed` monkey-patch alongside an existing pnpm patch

- **Where**: root `package.json` → `"postinstall"` runs:
  ```sh
  [ "$EAS_BUILD" = 'true' ] && cd apps/mobile && npm install --legacy-peer-deps && sed -i.bak 's|return requestedPermissions\.contains(permission)|return requestedPermissions?.contains(permission) ?: false|' node_modules/expo-modules-core/.../PermissionsService.kt || true
  ```
- **Behavior**: on EAS Build, the script does a *second* `npm install` inside `apps/mobile` and rewrites a Kotlin file in `node_modules`.
- **Conflict**: `pnpm-workspace.yaml` already declares the same fix as a proper pnpm patch (`patches/expo-modules-core@1.12.26.patch`). Two mechanisms patching the same line is fragile — if either drifts, the build silently uses the wrong version.
- **Risk**: build reproducibility / supply-chain fragility (not direct CVE).
- **Status**: open.
- **Fix**: drop the `sed` from `postinstall`. Verify EAS Build honors `pnpm-workspace.yaml > patchedDependencies` (it does as of EAS Build 14+). Keep `patches/expo-modules-core@1.12.26.patch` as the single source of truth (documented in `patches/README.md`).

## 3. Large brand PNGs duplicated at repo root

- **Files**: `Logo sem fundo com texto.png` (3.4 MB), `Logo sem fundo sem texto em png.png` (3.6 MB).
- **Same content is already** versioned under `apps/web/public/brand/logo-full.png`, `apps/web/public/brand/logo-mark.png`, `apps/mobile/assets/brand/logo-full.png`, `apps/mobile/assets/brand/logo-mark.png` (identical sizes).
- **Risk**: bloat — every clone pays ~7 MB twice for nothing. Not a security risk by itself, but root clutter weakens the portfolio signal.
- **Status**: open.
- **Fix**: `git rm` both root PNGs; keep the workspace-scoped copies. Consider compressing the workspace copies (4 MB PNG is unusual for a logo — likely a `tinypng`/`oxipng` pass would cut 70 %).

## 4. Internal-review markdown shipped at root

- **Files**: `analise-agendoctor.md` (competitor teardown), `design-language-plantao-medico.md` (internal visual exploration).
- **Risk**: not sensitive, but signals "scratch repo" to a reviewer skimming the portfolio.
- **Status**: open.
- **Fix**: either move to a private `notes/` folder added to `.gitignore`, or extract the durable parts (design tokens, competitor matrix) into `docs/` proper. Recommendation: delete from tracking, keep locally.

## 5. Duplicate deploy paths

- **Where**: `render.yaml` + `server.js` (unified Next + Nest on Render) **and** `.github/workflows/deploy.yml` (split: API → Railway, web → Vercel).
- **Risk**: a contributor merging to `main` triggers both pipelines if both are wired up; environment drift between Render and Railway becomes invisible. Today only one is the source of truth — but the repo doesn't say which.
- **Status**: mitigated (README now mentions both exist), open structurally.
- **Fix**: decide canonical path. Either delete the unused workflow / yaml, or gate the workflow on a branch / label (`if: github.event_name == 'workflow_dispatch'`). Add a one-liner to `docs/ARCHITECTURE.md` § 1 once chosen.

## 6. No CHANGELOG

- **Where**: no `CHANGELOG.md` at root nor per-workspace.
- **Risk**: low — but for a public repo with semver `0.0.1`, every consumer has to read git log.
- **Status**: open.
- **Fix**: add a root `CHANGELOG.md` in Keep-a-Changelog format. Tag the next release (`0.1.0`) so the App Store and Render deployments map to a Git tag.

## 7. Dependency CVE sweep

- Last `pnpm audit` not recorded in repo.
- **Status**: open.
- **Fix**: add `pnpm audit --prod --audit-level=high` step to `.github/workflows/ci.yml` (non-blocking for now), and a monthly Dependabot config for `npm` + `github-actions` ecosystems in `.github/dependabot.yml`.

## 8. `JWT_SECRET` fallback

- `api/.env.example` line 36 documents `JWT_SECRET=` as an optional fallback. Verify the code path never uses `JWT_SECRET` if both `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are set — otherwise a misconfigured prod env could silently fall back to a weak secret.
- **Status**: open (audit needed).
- **Fix**: add a startup assertion in `api/src/main.ts` or the auth module: throw on boot if neither pair is set, log a warning if both `JWT_SECRET` and the access/refresh pair are set.

---

_Last updated: 2026-05-28._
