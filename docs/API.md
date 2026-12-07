# QueueLess — API Documentation

Base URL: `/api`

## Health Check
- `GET /api/health`
  - Verifies Express runtime and live PostgreSQL connectivity (`SELECT 1`).

## Authentication (Phase 2)
Session tokens are stored hashed (SHA-256) in `user_sessions` and delivered in an HTTP-only `SameSite=Lax` cookie (`ql_session`).

- `POST /api/auth/register` — Register a new user account (`name`, `email`, `phone?`, `password`), hashes password with Argon2id, sets session cookie.
- `POST /api/auth/login` — Authenticate with `email` and `password`, creates DB session, sets session cookie.
- `POST /api/auth/logout` — Revokes the current `user_sessions` record and clears the session cookie.
- `GET /api/auth/me` — Requires auth. Returns `{ user, businessId, role, membershipId, business }` derived strictly from DB session.

## Business Onboarding & Tenant Profile (Phase 2)
All business-scoped endpoints derive `business_id` and `role` from the authenticated DB session (never from request parameters/body).

- `POST /api/businesses/onboard` — Requires auth. Creates a `Business`, `BusinessMember` (`OWNER`), default `BusinessBranch`, `BusinessSetting`, `NotificationPreference`, and `Subscription`.
- `GET /api/businesses/current` — Requires auth + active business membership. Returns tenant business profile, settings, subscription, and resource counts.
- `PATCH /api/businesses/current` — Requires auth + `OWNER` or `MANAGER` role. Updates business profile (`name`, `category`, `address`, `timezone`).

## Services, Queues, Sessions & Token Issuance (Phase 3)
- `GET /api/services` — List tenant services.
- `POST /api/services` (`OWNER`, `MANAGER`) — Create a service (`name`, `tokenPrefix`, `estimatedDuration`, `description?`).
- `PATCH /api/services/:serviceId` (`OWNER`, `MANAGER`) — Update or activate/deactivate a service.
- `GET /api/queues` — List tenant queues with today's session (running midnight auto-rollover if date changed) and token counts.
- `POST /api/queues` (`OWNER`, `MANAGER`) — Create a queue linked to a tenant service and initialize today's session.
- `PATCH /api/queues/:queueId` (`OWNER`, `MANAGER`) — Update queue properties or active status.
- `GET /api/queues/:queueId/session` — Fetch today's queue session and ordered tokens (running midnight auto-rollover if needed).
- `PATCH /api/queues/:queueId/session/status` (`OWNER`, `MANAGER`, `STAFF`) — Transition today's queue session between `OPEN`, `PAUSED`, and `CLOSED`.
- `POST /api/queues/:queueId/tokens` (`OWNER`, `MANAGER`, `STAFF`) — Issue a concurrency-safe token (`SELECT ... FOR UPDATE` on `queue_sessions`) with `WAITING` initial status and `token_events` history.

## QR Generation & Public Customer / Display Endpoints (Phase 4)
- `GET /api/businesses/current/qr` (`OWNER`, `MANAGER`, `STAFF`) — Generate QR code (`json`, `png`, or `svg`) for `/b/:slug`, `/b/:slug?queue=:queueId`, or `/display/:queueId`.
- `GET /api/public/businesses/:slug` — Public business info, active queues, waiting counts, and approximate wait time (no phone numbers leaked).
- `POST /api/public/businesses/:slug/queues/:queueId/join` — Public customer join with per-IP rate limiting, duplicate active phone check, and lightweight `ql_device` cookie limit.
- `GET /api/public/tokens/:trackingToken` — Live token tracking state, position ahead, approximate wait time, and current "Now Serving" codes.
- `POST /api/public/tokens/:trackingToken/cancel` — Customer self-cancellation for `WAITING` or `CALLED` tokens.
- `GET /api/public/display/:queueId` — Public read-only Waiting Area TV Display feed (`nowServing` and `upNext` token codes without customer phone numbers).

## Live Queue Controls & Staff Management (Phase 5)
- `POST /api/queues/:queueId/call-next` (`OWNER`, `MANAGER`, `STAFF`) — Concurrency-safe (`FOR UPDATE SKIP LOCKED`) call of the next `WAITING` token (`WAITING` → `CALLED`).
- `POST /api/tokens/:tokenId/recall` (`OWNER`, `MANAGER`, `STAFF`) — Re-call a `CALLED`, `SKIPPED`, or `NO_SHOW` token.
- `POST /api/tokens/:tokenId/start` (`OWNER`, `MANAGER`, `STAFF`) — Start service (`WAITING`/`CALLED` → `SERVING`).
- `POST /api/tokens/:tokenId/complete` (`OWNER`, `MANAGER`, `STAFF`) — Complete service (`SERVING` → `COMPLETED`).
- `POST /api/tokens/:tokenId/skip` (`OWNER`, `MANAGER`, `STAFF`) — Skip (`WAITING`/`CALLED` → `SKIPPED`).
- `POST /api/tokens/:tokenId/no-show` (`OWNER`, `MANAGER`, `STAFF`) — Mark no-show (`CALLED` → `NO_SHOW`).
- `POST /api/tokens/:tokenId/cancel` (`OWNER`, `MANAGER`, `STAFF`) — Staff cancellation (`→ CANCELLED`).
- `POST /api/tokens/:tokenId/requeue` (`OWNER`, `MANAGER`, `STAFF`) — Return `SERVING`, `SKIPPED`, or `NO_SHOW` token back to `WAITING`.
- `GET /api/staff` — List team members and their queue/counter assignments.
- `GET /api/staff/my-queues` — List queues assigned to the authenticated staff member.
- `POST /api/staff` (`OWNER`, `MANAGER`) — Create a `STAFF` (or `MANAGER`, owner-only) member with Argon2id password and optional queue assignments.
- `PATCH /api/staff/:memberId` (`OWNER`, `MANAGER`) — Update role or active status (deactivating revokes active `user_sessions`).
- `PUT /api/staff/:memberId/assignments` (`OWNER`, `MANAGER`) — Replace queue & counter label assignments for a team member.

## Smart Wait Engine & Queue Analytics (Phase 7)
- `GET /api/analytics/overview?days=7` (`OWNER`, `MANAGER`) — Aggregated token metrics (completion rate, walk-in vs QR split, average wait & service durations, daily trend, per-queue breakdown with live Smart Wait Engine estimates).
- `GET /api/analytics/history?queueId=&status=&limit=50` (`OWNER`, `MANAGER`) — Filterable historical token ledger preserving all past records.

## Security, Settings & Platform Admin (Phase 8)
- `POST /api/auth/logout-all` — Revokes all active DB sessions for the authenticated user.
- `PATCH /api/businesses/current/settings` (`OWNER`, `MANAGER`) — Update tenant operational & anti-spam settings (`allowWalkIns`, `allowPublicJoin`, `requirePhone`, `maxActiveTokensPerDevice`, `tvChimeEnabled`).
- `GET /api/admin/overview` (`isPlatformAdmin`) — Platform-wide business, user, session, and token usage metrics.
- `GET /api/admin/businesses` (`isPlatformAdmin`) — List all tenant businesses and counts.
- `PATCH /api/admin/businesses/:businessId` (`isPlatformAdmin`) — Activate or suspend a business tenant.
- `GET /api/admin/users` (`isPlatformAdmin`) — List all platform users (excluding password hashes).
- `GET /api/admin/audit-logs` (`isPlatformAdmin`) — Filterable platform audit log feed.

## SMS/WhatsApp Alerts & Paid Billing
- `GET /api/notifications/preferences` (`OWNER`, `MANAGER`) — Retrieve `NotificationPreference`, provider mode (`sandbox` or `twilio`), and monthly alert quota.
- `PATCH /api/notifications/preferences` (`OWNER`, `MANAGER`) — Configure `notifyOnJoin`, `notifyWhenNext`, `notifyOnCall`, and active channels (`WEB_PUSH`, `SMS`, `WHATSAPP`).
- `GET /api/notifications/logs` (`OWNER`, `MANAGER`) — Delivery history for SMS/WhatsApp alerts.
- `POST /api/notifications/test` (`OWNER`, `MANAGER`) — Send a test SMS or WhatsApp alert.
- `GET /api/billing/subscription` — Current subscription plan, limits, and monthly resource usage.
- `POST /api/billing/checkout` (`OWNER`) — Upgrade to `PRO` or `BUSINESS` via Stripe Checkout or Sandbox instant activation.
- `POST /api/billing/cancel` (`OWNER`) — Cancel paid plan and revert to `FREE`.
- `POST /api/billing/webhook` — Stripe webhook endpoint (`Stripe-Signature` verified).

*(Additional endpoints will be documented as subsequent phases are implemented.)*
