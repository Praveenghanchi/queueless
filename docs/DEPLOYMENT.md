# QueueLess — Pilot Deployment Guide (3–5 Local Businesses)

This guide covers deploying QueueLess on a single Linux VPS (1–2 vCPU, 1–2 GB RAM) using Docker Compose, Nginx, and automatic HTTPS via Caddy.

## 1. Prerequisites
- Ubuntu 24.04 / Debian 12 VPS with Docker Engine + Docker Compose plugin
- A domain or subdomain (e.g. `pilot.yourdomain.com`) pointing to the server IP
- Ports `80` and `443` open in firewall (`ufw allow 80,443/tcp`)

## 2. Configure Production Environment
```bash
cp .env.production.example .env.production
```
Edit `.env.production`:
- Set a strong random `POSTGRES_PASSWORD` (e.g. `openssl rand -hex 24`).
- Set `FRONTEND_URL` and `CORS_ORIGIN` to your exact HTTPS URL (`https://pilot.yourdomain.com`).
- Keep `COOKIE_SECURE=true` when serving behind HTTPS.

## 3. Build & Start Production Stack
```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```
On startup, the backend container automatically runs `npx prisma migrate deploy` before listening on internal port `5000`. The Nginx frontend container serves the built React app and reverse-proxies `/api/` and `/socket.io/` on `127.0.0.1:8080` (or `${APP_HTTP_PORT}`).

Verify container health:
```bash
docker compose --env-file .env.production -f docker-compose.prod.yml ps
curl -s http://127.0.0.1:8080/api/health
```

## 4. Enable HTTPS Reverse Proxy (Caddy)
Install Caddy on the host (or adjust [Caddyfile.example](../deploy/Caddyfile.example)), set your domain, and reload:
```bash
sudo cp deploy/Caddyfile.example /etc/caddy/Caddyfile
# Edit /etc/caddy/Caddyfile with your real domain
sudo systemctl reload caddy
```

## 5. Bootstrap Platform Admin
Create your production Platform Admin account without seeding demo businesses:
```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec \
  -e ADMIN_NAME="Your Name" \
  -e ADMIN_EMAIL="admin@yourdomain.com" \
  -e ADMIN_PASSWORD="USE_A_STRONG_PASSWORD" \
  backend npm run admin:create
```
Sign in at `https://pilot.yourdomain.com/login` to access `/admin` (business oversight, user list, platform metrics, and audit logs).

## 6. Onboarding 3–5 Pilot Businesses
For each pilot clinic, salon, or service center:
1. Have the owner register at `/register` and complete `/onboarding` (choosing their unique `/b/:slug` and local IANA timezone so midnight auto-rollover triggers at their local midnight).
2. In `/dashboard/queues`, create Services (e.g., `General Checkup`, prefix `A`, `15 min`) and Queues.
3. Download and print the queue QR code from the dashboard (`Business QR Code` or per-queue `QR`) for the entrance standee.
4. Add staff accounts in `/dashboard/staff` and assign them to queues & counters (`Desk 1`, `Desk 2`).
5. Open `/display/:queueId` full-screen on a waiting-area TV/tablet and click **Enable Chime**.
6. Configure anti-spam & walk-in settings in `/dashboard` (`allowPublicJoin`, `requirePhone`, `maxActiveTokensPerDevice`).

## 7. Daily Backups & Maintenance
**Create a PostgreSQL backup:**
```bash
docker exec queueless-postgres-prod pg_dump -U queueless queueless > backup_$(date +%F).sql
```
**Restore from backup:**
```bash
cat backup_YYYY-MM-DD.sql | docker exec -i queueless-postgres-prod psql -U queueless -d queueless
```
**Update deployment after pulling changes:**
```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```
