# QueueLess

**Skip the line. Save your time.**

Multi-tenant SaaS queue management platform for local clinics, salons, banks, civic offices, and service centers.

## Tech Stack

- **Frontend:** React.js (JavaScript), Vite, Tailwind CSS, React Router, Axios, `socket.io-client`
- **Backend:** Node.js (ESM), Express.js, Socket.IO, Prisma ORM, Zod, Argon2id, `qrcode`
- **Database:** PostgreSQL 16 (Docker Compose for local dev & production)

## Key Modules

- **Customer Public Flow (`/b/:slug`, `/track/:trackingToken`):** Browse services, anti-spam QR join (`ql_device` cookie + duplicate-phone guard + rate limiting), live token status, Smart Wait estimate, self-cancellation, and Socket.IO auto-resync.
- **Waiting Area TV Display (`/display/:queueId`):** Full-screen read-only Now Serving & Up Next board with Web Audio chime and real-time updates.
- **Business & Staff Workspace (`/dashboard`, `/dashboard/console`, `/dashboard/queues`, `/dashboard/staff`, `/dashboard/analytics`):** Onboarding, service/queue CRUD, daily sessions with timezone-aware midnight auto-rollover, concurrency-safe token issuance & `FOR UPDATE SKIP LOCKED` call-next, manual walk-ins, staff counter assignments, and queue analytics.
- **Platform Admin (`/admin`):** Multi-tenant overview, business activation/suspension, user directory, and audit logs.

## Local Development Quickstart

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL with Docker Compose:
   ```bash
   docker compose up -d
   ```
3. Install backend dependencies, generate Prisma client, apply migrations, and seed demo data:
   ```bash
   cd backend
   npm install
   npm run prisma:generate
   npm run prisma:migrate
   npm run prisma:seed
   npm run dev
   ```
4. In a new terminal, install frontend dependencies and start Vite:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. Open:
   - App: `http://localhost:5173`
   - Public Demo Queue: `http://localhost:5173/b/sunrise-dental`
   - Health Check: `http://localhost:5000/api/health`

### Demo Accounts (Created by `npm run prisma:seed`)
- **Platform Admin:** `admin@queueless.local` / `AdminPass123!`
- **Sunrise Dental Owner:** `owner@sunrisedental.local` / `DemoPass123!`
- **Sunrise Dental Staff:** `staff1@sunrisedental.local` / `DemoPass123!`
- **Metro Hair Owner:** `owner@metrohair.local` / `DemoPass123!`

## Documentation
- [Product Requirements](docs/PRD.md)
- [Database Architecture](docs/DATABASE.md)
- [API Reference](docs/API.md)
- [Pilot Deployment Guide](docs/DEPLOYMENT.md)
