# QueueLess — Product Requirements Document (MVP)

## Overview
**QueueLess** ("Skip the line. Save your time.") is a multi-tenant SaaS queue management platform allowing local businesses to replace physical queues with QR-based digital tokens, live status tracking, and waiting-area TV displays.

## Core MVP Workflow
1. Business Registration & Onboarding
2. Service & Queue Creation
3. QR Code Generation
4. Customer Join (Public Web, no app/login) or Manual Walk-in Token (Staff)
5. Concurrency-Safe Token Generation (`A-001`)
6. Staff Queue Controls (Call / Serve / Complete / Skip / Recall / Hold / Resume)
7. Real-Time Customer Tracking & Waiting Area TV Display (`/display/:queueId`)

## User Roles
- **Customer (Public):** Browse `/b/:slug`, join queue, track live position and approximate wait time, cancel token.
- **TV Display (Public Read-Only):** `/display/:queueId` showing Now Serving and Up Next with optional chime.
- **Business (Owner / Manager):** Onboarding, services & queues CRUD, QR generation, staff management, queue controls, analytics.
- **Staff:** View assigned queues, call next, update token statuses.
- **Platform Admin:** Manage businesses, users, usage, and audit logs.
