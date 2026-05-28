# Security Policy

CONFIRMA PLANTAO handles operational data for hospitals (schedules, shift confirmations, financial records) and individual healthcare professionals. Security reports are taken seriously and handled privately.

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security problems.

- Email: **knovihax@gmail.com**
- Subject prefix: `[security][plantaosync]`
- Include: affected component (`web` / `mobile` / `api` / `shared`), steps to reproduce, impact, and (when possible) a minimal proof of concept.

You will receive an acknowledgement within 72 hours. Coordinated disclosure is preferred — please give the maintainer a reasonable window to patch before publishing details.

## Scope

In scope:

- `api/` (NestJS) — authentication, authorization, tenant isolation, input validation, file uploads (S3), webhook handlers, error disclosure.
- `apps/web/` (Next.js) — authentication flows, cookies, CSP/headers, dependency CVEs.
- `apps/mobile/` (Expo shell) — token storage, deep links, WebView origin handling.
- `packages/shared/`, build / CI / deploy configuration when it affects runtime security.

Out of scope:

- Reports against demo/seed data on staging.
- Social engineering of contributors.
- Issues that require physical access to a logged-in device.
- Self-XSS without a delivery vector.

## Sensitive data

- Patient data must never be committed to this repository — not in fixtures, seeds, screenshots, test data or logs.
- Secrets, service accounts, signing keys (`.p8`, `GoogleService-Info.plist`, `google-services.json`, `FIREBASE_SERVICE_ACCOUNT`, `STRIPE_SECRET_KEY`, etc.) are blocked by `.gitignore`. If you spot one in history, report it via the channel above.

## Supported versions

The project is currently at `0.0.1` and runs from `main`. Security fixes are applied directly to `main`. There is no LTS branch.

## Hardening status

The current hardening posture, known gaps and the remediation plan are tracked in [`docs/SECURITY_REMEDIATION_PLAN.md`](./docs/SECURITY_REMEDIATION_PLAN.md).
