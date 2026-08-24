# YouGo — Vehicle Intake & Job Card (POC)

A proof-of-concept Next.js + Supabase app for a fleet workshop to scan vehicles in, run intake inspections, and manage job cards through to completion.

## Prerequisites

- Node.js (18+) and npm
- Docker (for the local Supabase stack)
- Supabase CLI (`npx supabase` works without a global install)

## Setup

```bash
npm install
npx supabase start
```

Copy `.env.local.example` to `.env.local` and fill in the URL/keys printed by `supabase start`:

```bash
cp .env.local.example .env.local
```

Then apply migrations and seed test data:

```bash
npx supabase db reset
npm run seed
```

## Run

```bash
npm run dev
```

Open http://localhost:3000 — it redirects to `/login`.

## Test

```bash
npm run test:unit
npm run test:e2e
```

## Seeded test accounts

All accounts use the password `password123`.

| Email | Role |
| --- | --- |
| manager@yougo.test | Workshop manager |
| inspector@yougo.test | Intake inspector |
| tech@yougo.test | Technician |
