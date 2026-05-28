# Architecture

This document complements the top-level [README](../README.md). It describes the monorepo shape, the 1-click confirmation flow, the notification pipeline and the payment flow.

All names are taken from the actual codebase — no fictional services.

## 1. Monorepo shape

```text
PlantaoSync/
├── apps/
│   ├── web/          Next.js 14 App Router (PWA · marketing + dashboard)
│   └── mobile/       Expo SDK 51 (WebView shell pointing at apps/web)
├── api/              NestJS 10 + Prisma + PostgreSQL
├── packages/
│   └── shared/       @agendaplantao/shared — domain types + plan constants
├── docs/             Architecture, S3 setup, design system, App Store guide
├── scripts/          Root-level env loader, iOS log capture, ASC status CLI
├── docker-compose.yml   Postgres + Redis for local dev
├── render.yaml          Single-service unified deploy (Next + Nest)
├── server.js            Unified entry used by Render
├── turbo.json           Turbo pipeline (build / dev / lint / test / db:*)
└── pnpm-workspace.yaml  apps/* + packages/* + api
```

Workspace orchestration: **Turborepo 2** drives `build / dev / lint / test / format` across apps with `^build` deps, and **pnpm 10** wires the workspace graph (`@agendaplantao/shared` is consumed by both `web` and `api` via `workspace:*`).

Two deploy strategies coexist:

- `render.yaml` + `server.js` — unified service running Next on `/` and Nest on `/api/v1` behind the same Node process (production today).
- `.github/workflows/deploy.yml` — split deploy (API to Railway, web to Vercel). Toggle per environment.

## 2. 1-click confirmation flow

The core product motion is publishing a shift schedule and getting it confirmed in one tap. The pipeline:

```text
MANAGER (web)                API                            PROFESSIONAL (web/mobile)
─────────────                ───                            ────────────────────────
[1] create Schedule    ─►   POST /api/v1/schedules         (draft)
[2] publish            ─►   POST /api/v1/schedules/:id/publish
                                │
                                ├─ ScheduleStatus = PUBLISHED
                                ├─ AuditLog entry
                                ├─ Socket.IO emit on /schedules
                                │     event: "schedule.published"
                                └─ BullMQ job: notify eligible professionals
                                                                │
                                                                ▼
                                                      [3] push notification (FCM)
                                                          + in-app Notification row
                                                                │
                                                                ▼
[6] dashboard updates  ◄─   Socket.IO emit              [4] open shift detail
     event: "shift.confirmed"                            [5] POST /confirmations
                                ▲                            (1-click confirm)
                                │
                                ├─ validate role + tenant
                                ├─ validate time conflict
                                ├─ validate Subscription plan limits
                                ├─ ShiftConfirmation row (CONFIRMED)
                                ├─ FinancialRecord row (pending)
                                └─ AuditLog entry
```

Server-side guarantees on confirm (from the `confirmations` module):

- **Tenant isolation**: confirmation is rejected unless `user.tenantId === shift.location.tenantId`.
- **Time-conflict check**: existing confirmations on the same professional with overlapping windows reject.
- **Plan enforcement**: queried against the `Subscription` row; cap on active confirmations per plan.
- **Cancellation**: same endpoint family allows `cancel`, which keeps the audit trail (no row deletion).

WebSocket consumers (manager dashboard) get a real-time `shift.confirmed` event in the `/schedules` namespace.

## 3. Notification pipeline

Push + in-app notifications are intentionally **soft-required** so the API can run in degraded mode for local dev or when Firebase/Redis are not configured.

```text
trigger (controller / event listener)
        │
        ▼
NestJS NotificationsService.enqueue()
        │
        ├─ if REDIS_URL / REDIS_HOST set ─► BullMQ queue: "notifications"
        │                                       │
        │                                       ▼
        │                                  worker (api process)
        │                                       │
        │                                       ├─ Notification row (Prisma)
        │                                       └─ FCM via firebase-admin
        │                                              └─ PushToken[] for user
        │
        └─ else                            ─► no-op (module not loaded)
```

Tokens live in the `PushToken` table, one per device. The mobile app posts its FCM token to `POST /api/v1/notifications/push-token` after auth. Toggling Firebase off (`FIREBASE_SERVICE_ACCOUNT` empty) short-circuits the send step but still writes the in-app `Notification` row.

Events that schedule a notification today: schedule published, shift confirmed, swap requested/accepted, subscription state changes.

## 4. Payment flow (subscription)

Subscriptions are managed via **Stripe Checkout** in the web app. The API holds the source of truth in the `Subscription` table and enforces plan limits at the confirmation step (section 2).

```text
USER (web)                  Next.js route                 Stripe                       API
──────────                  ─────────────                 ──────                       ───
[1] click "upgrade"   ─►   /api/checkout/session
                                │
                                ├─ build line items
                                │  (STRIPE_PRICE_* or dynamic)
                                └─ stripe.checkout.sessions.create
                                                                │
[2] redirect          ◄─────────────────────────────────────────┘
[3] pay on Stripe ───────────────────────────►  checkout.session.completed
                                                                │
                                                                ▼
                                                          webhook ─►   /api/v1/subscriptions/webhook
                                                                              │
                                                                              ├─ upsert Subscription
                                                                              │  (plan, status, periodEnd)
                                                                              └─ AuditLog
[4] dashboard reflects new plan limits  ◄────  GET /api/v1/subscriptions/me
```

Price IDs are configurable through env (`STRIPE_PRICE_BASIC_MONTHLY`, etc.). When omitted, the checkout route falls back to dynamically created prices using the landing page values — useful for staging without pre-provisioned products.

## 5. Data model (high level)

Central Prisma entities (see `api/prisma/schema.prisma` for fields):

- **Tenant graph**: `Organization` ─< `User` (with `UserRole`) ─< `RefreshToken`, `PushToken`
- **Scheduling**: `Organization` ─< `Location` ─< `Schedule` ─< `Shift` ─< `ShiftConfirmation`
- **Billing**: `Organization` ─1─ `Subscription` (with `Plan` enum, `SubscriptionStatus`)
- **Finance**: `ShiftConfirmation` ─< `FinancialRecord` (`FinancialStatus`)
- **Cross-cutting**: `Notification`, `AuditLog`

Multi-tenant isolation is enforced in every service via the authenticated user's `tenantId`.

## 6. Local infra

`docker-compose.yml` provides Postgres + Redis. The API self-registers the `notifications` module only when Redis vars are present, so a developer can run the API against Postgres alone for most flows.

## 7. CI

`.github/workflows/ci.yml` runs on push to `main`/`develop` and on PRs to `main`:

- `lint` — `pnpm lint` + `prisma generate`
- `test-api` — Jest against a real Postgres + Redis service container
- `build` — `pnpm build` (Turbo) for all workspaces

`.github/workflows/deploy.yml` covers the split-deploy path.
