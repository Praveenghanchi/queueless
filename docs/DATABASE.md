# QueueLess — Database Architecture

PostgreSQL 16 managed via Prisma ORM (`backend/prisma/schema.prisma`).

## Tenant Isolation Rules
- Every table uses UUID primary keys (`@db.Uuid`).
- Every tenant-scoped table includes a `business_id` foreign key referencing `businesses(id)` and indexed for strict tenant-scoped queries.
- Token generation uses PostgreSQL transactions and row-level locking (`SELECT ... FOR UPDATE`) on `queue_sessions` plus unique constraints on `(session_id, sequence_number)` and `(session_id, token_code)`.

## Tables (16)
1. `users` — Authenticated user accounts (business owners, managers, staff, platform admins)
2. `user_sessions` — DB-backed HTTP-only session records (`token_hash`, expiry, revocation)
3. `businesses` — Tenant root entity with unique `slug`
4. `business_members` — User-to-business membership and RBAC role (`OWNER`, `MANAGER`, `STAFF`)
5. `business_branches` — Physical branch locations per business
6. `services` — Offered services with `token_prefix` and `estimated_duration`
7. `queues` — Active queues linked to services
8. `queue_sessions` — Daily queue sessions (`OPEN`, `PAUSED`, `CLOSED`) with `last_sequence`
9. `tokens` — Queue tokens with lifecycle status, sequence number, and `tracking_token`
10. `token_events` — Immutable audit trail of token status transitions
11. `staff_assignments` — Assignment of business members to queues/counters
12. `notifications` — Notification delivery log
13. `notification_preferences` — Per-business notification configuration
14. `business_settings` — Per-business operational settings (anti-spam, TV chime, rollover)
15. `audit_logs` — Critical security and administrative action log
16. `subscriptions` — Tenant subscription plan & status (future billing)
