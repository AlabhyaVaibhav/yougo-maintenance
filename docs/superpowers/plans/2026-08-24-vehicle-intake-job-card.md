# Vehicle Intake & Job Card System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the POC vehicle intake & job-card system for YouGo Mobility's own fleet workshop — scan a vehicle in, inspect it, and let the Workshop Manager break the work into costed tasks assigned to technicians.

**Architecture:** Single Next.js (App Router, TypeScript) app with two responsive route groups — `/shopfloor/*` (installable PWA, used by Intake/Inspector and Technician roles) and `/dashboard/*` (Workshop Manager). Supabase provides Postgres, Auth, and Storage. Server Actions handle all writes; role checks are enforced both in middleware and at the database layer (RLS + a `security definer` RPC for technician task updates).

**Tech Stack:** Next.js 14 (App Router) + TypeScript, Tailwind CSS, Supabase (`@supabase/supabase-js`, `@supabase/ssr`), `html5-qrcode`, `@serwist/next` (PWA), Vitest (unit), Playwright (E2E), `tsx` (seed script).

**Spec:** `docs/superpowers/specs/2026-08-24-vehicle-intake-job-card-design.md`

## Global Constraints

- Own-fleet vehicles only in this POC — no external-customer flow (spec: Non-goals).
- Three roles only: `intake_inspector`, `workshop_manager`, `technician` (spec: Roles).
- Task cost = one editable `parts_cost` + `labor_cost` pair per task, editable by Workshop Manager only (spec: Data model / Assumption).
- No offline queue, no notifications, no gomygps.in integration in this POC (spec: Non-goals).
- Technicians may only update the `status` field of tasks assigned to them — enforced via a `security definer` RPC, not direct table writes.
- **Known gap vs. spec:** the spec's error-handling section calls for "optimistic UI with retry-on-failure for form submissions." This plan uses plain Next.js Server Action form posts (no client-side optimistic state, no automatic retry) — acceptable for a POC being used on workshop wifi with a human retrying by resubmitting, but call this out explicitly if the POC graduates to production use; add retry/optimistic-UI as a follow-up task at that point rather than building it speculatively now.

---

## File Structure

```
yougo/
  .env.local.example
  next.config.mjs
  tailwind.config.ts
  vitest.config.ts
  playwright.config.ts
  package.json
  src/
    middleware.ts
    lib/
      supabase/
        client.ts            # browser client
        server.ts             # server (RSC/Server Action) client
        database.types.ts     # hand-authored types matching the schema
      domain/
        jobCard.ts             # pure logic: status transitions, cost totals, close rules
        jobCard.test.ts
      actions/
        intake.ts              # createIntake, findVehicle
        inspection.ts          # createInspection
        jobCard.ts              # createJobCardWithTasks, updateTaskCost, closeJobCard
        tasks.ts                # updateTaskStatus
    app/
      layout.tsx
      globals.css
      login/page.tsx
      dashboard/
        layout.tsx              # role guard: workshop_manager
        inspections/page.tsx
        inspections/[inspectionId]/page.tsx
        job-cards/page.tsx
        job-cards/[jobCardId]/page.tsx
      shopfloor/
        layout.tsx              # role guard: intake_inspector | technician
        scan/page.tsx
        inspect/[intakeId]/page.tsx
        my-tasks/page.tsx
        my-tasks/[taskId]/page.tsx
    components/
      QrScanner.tsx
      ChecklistForm.tsx
  supabase/
    migrations/0001_init_schema.sql
  scripts/
    seed.ts
  tests/
    e2e/happy-path.spec.ts
  public/
    manifest.json
```

---

### Task 1: Project scaffold and tooling

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.mjs`, `tailwind.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `.gitignore`, `.env.local.example`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`

**Interfaces:**
- Consumes: nothing (first task)
- Produces: a running Next.js dev server, `vitest run` and `npx playwright test` command availability for later tasks

- [ ] **Step 1: Scaffold the Next.js app**

This worktree already contains a `docs/` directory and a `.superpowers/` tooling
directory, so scaffold into a temp directory and merge rather than running
`create-next-app` directly against a non-empty target (its empty-directory
check may refuse or prompt):

```bash
npx create-next-app@latest /tmp/yougo-scaffold --typescript --tailwind --app --eslint --import-alias "@/*" --use-npm --yes
cp -a /tmp/yougo-scaffold/. .
rm -rf /tmp/yougo-scaffold
echo ".superpowers/" >> .gitignore
```

The `--yes` flag skips interactive prompts, defaulting to Tailwind, App Router,
`src/` directory, and the `@/*` import alias — verify `src/app/` exists after
the copy to confirm those defaults landed.

- [ ] **Step 2: Install runtime dependencies**

```bash
npm install @supabase/supabase-js @supabase/ssr html5-qrcode @serwist/next serwist
```

- [ ] **Step 3: Install dev/test dependencies**

```bash
npm install -D vitest @vitest/ui playwright @playwright/test tsx
npx playwright install --with-deps chromium
```

- [ ] **Step 4: Add Vitest config**

Create `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
```

- [ ] **Step 5: Add Playwright config**

Create `playwright.config.ts`:

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:3000',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
  },
});
```

`workers: 1` is required, not a performance knob: every spec file in this plan
hits the same local Supabase dev database with no per-test transactional
isolation, and several tests (Tasks 9, 11, 13) find "their" row via
"most recently created/updated" (`nth=0`) — that ordering is only safe under
strictly serial execution.

- [ ] **Step 6: Add npm scripts**

Edit `package.json` `scripts` section to include:

```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "test:unit": "vitest run",
  "test:e2e": "playwright test",
  "seed": "tsx scripts/seed.ts"
}
```

- [ ] **Step 7: Add `.env.local.example`**

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

- [ ] **Step 8: Verify the app boots**

Run: `npm run dev`, then in another shell: `curl -sf http://localhost:3000 -o /dev/null -w "%{http_code}\n"`
Expected: `200`. Stop the dev server after confirming.

- [ ] **Step 9: Verify test runners are wired**

Run: `npm run test:unit`
Expected: passes with "No test files found" (no tests exist yet) — confirms Vitest runs without config errors.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js app with Tailwind, Vitest, Playwright"
```

---

### Task 2: Database schema, RLS, and storage bucket

**Files:**
- Create: `supabase/migrations/0001_init_schema.sql`
- Create: `.env.local` (local dev only, not committed — populated from `supabase start` output)

**Interfaces:**
- Consumes: nothing
- Produces: tables `profiles`, `vehicles`, `intakes`, `inspections`, `inspection_checklist_items`, `inspection_photos`, `job_cards`, `job_card_tasks`; enum types `user_role`, `task_status`, `job_card_status`, `checklist_item_status`; RPC `update_own_task_status(p_task_id uuid, p_status task_status)`; storage bucket `inspection-photos`. All later tasks' Supabase queries and types are built against this exact schema.

- [ ] **Step 1: Initialize Supabase local project**

```bash
npx supabase init
npx supabase start
```

Copy the printed `API URL`, `anon key`, and `service_role key` into a new `.env.local` (matching the keys in `.env.local.example`). Confirm `.env.local` is listed in `.gitignore`.

- [ ] **Step 2: Write the schema migration**

Create `supabase/migrations/0001_init_schema.sql`:

```sql
create type user_role as enum ('intake_inspector', 'workshop_manager', 'technician');
create type task_status as enum ('pending', 'in_progress', 'done');
create type job_card_status as enum ('open', 'in_progress', 'completed', 'closed');
create type checklist_item_status as enum ('ok', 'issue');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role user_role not null,
  created_at timestamptz not null default now()
);

create table vehicles (
  id uuid primary key default gen_random_uuid(),
  registration_number text not null unique,
  model text not null,
  qr_code_value text not null unique,
  created_at timestamptz not null default now()
);

create table intakes (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references vehicles(id),
  scanned_by uuid not null references profiles(id),
  odometer_km integer not null check (odometer_km >= 0),
  arrived_at timestamptz not null default now()
);

create table inspections (
  id uuid primary key default gen_random_uuid(),
  intake_id uuid not null references intakes(id),
  inspector_id uuid not null references profiles(id),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table inspection_checklist_items (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references inspections(id) on delete cascade,
  item_name text not null,
  status checklist_item_status not null,
  notes text not null default ''
);

create table inspection_photos (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references inspections(id) on delete cascade,
  url text not null
);

create table job_cards (
  id uuid primary key default gen_random_uuid(),
  intake_id uuid not null references intakes(id),
  created_by uuid not null references profiles(id),
  status job_card_status not null default 'open',
  created_at timestamptz not null default now()
);

create table job_card_tasks (
  id uuid primary key default gen_random_uuid(),
  job_card_id uuid not null references job_cards(id) on delete cascade,
  description text not null,
  assigned_to uuid not null references profiles(id),
  status task_status not null default 'pending',
  parts_cost numeric(10, 2) not null default 0 check (parts_cost >= 0),
  labor_cost numeric(10, 2) not null default 0 check (labor_cost >= 0),
  updated_at timestamptz not null default now()
);

-- RLS

alter table profiles enable row level security;
alter table vehicles enable row level security;
alter table intakes enable row level security;
alter table inspections enable row level security;
alter table inspection_checklist_items enable row level security;
alter table inspection_photos enable row level security;
alter table job_cards enable row level security;
alter table job_card_tasks enable row level security;

create function current_role_name() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid();
$$;

create policy "profiles: read own or if manager" on profiles for select
  using (id = auth.uid() or current_role_name() = 'workshop_manager');

create policy "vehicles: any authenticated staff can read" on vehicles for select
  using (auth.uid() is not null);

create policy "intakes: inspector can insert" on intakes for insert
  with check (current_role_name() = 'intake_inspector' and scanned_by = auth.uid());
create policy "intakes: inspector and manager can read" on intakes for select
  using (current_role_name() in ('intake_inspector', 'workshop_manager'));

create policy "inspections: inspector can insert" on inspections for insert
  with check (current_role_name() = 'intake_inspector' and inspector_id = auth.uid());
create policy "inspections: inspector and manager can read" on inspections for select
  using (current_role_name() in ('intake_inspector', 'workshop_manager'));

create policy "checklist items: inspector can insert" on inspection_checklist_items for insert
  with check (current_role_name() = 'intake_inspector');
create policy "checklist items: inspector and manager can read" on inspection_checklist_items for select
  using (current_role_name() in ('intake_inspector', 'workshop_manager'));

create policy "photos: inspector can insert" on inspection_photos for insert
  with check (current_role_name() = 'intake_inspector');
create policy "photos: inspector and manager can read" on inspection_photos for select
  using (current_role_name() in ('intake_inspector', 'workshop_manager'));

create policy "job cards: manager full access" on job_cards for all
  using (current_role_name() = 'workshop_manager')
  with check (current_role_name() = 'workshop_manager');
create policy "job cards: technician can read own" on job_cards for select
  using (exists (
    select 1 from job_card_tasks t
    where t.job_card_id = job_cards.id and t.assigned_to = auth.uid()
  ));

create policy "tasks: manager full access" on job_card_tasks for all
  using (current_role_name() = 'workshop_manager')
  with check (current_role_name() = 'workshop_manager');
create policy "tasks: technician can read own" on job_card_tasks for select
  using (assigned_to = auth.uid());

-- Technician status updates go through this RPC only (never direct table writes),
-- so a technician can change `status` without gaining column-level write access to cost fields.
create function update_own_task_status(p_task_id uuid, p_status task_status)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_assigned uuid;
begin
  if current_role_name() is distinct from 'technician' then
    raise exception 'only technicians can call update_own_task_status';
  end if;

  select assigned_to into v_assigned from job_card_tasks where id = p_task_id;
  if v_assigned is null then
    raise exception 'task not found';
  end if;
  if v_assigned is distinct from auth.uid() then
    raise exception 'not assigned to this task';
  end if;

  update job_card_tasks set status = p_status, updated_at = now() where id = p_task_id;
end;
$$;

-- Storage

insert into storage.buckets (id, name, public) values ('inspection-photos', 'inspection-photos', false);

create policy "inspection photos: staff can upload" on storage.objects for insert
  with check (bucket_id = 'inspection-photos' and auth.uid() is not null);
create policy "inspection photos: staff can read" on storage.objects for select
  using (bucket_id = 'inspection-photos' and auth.uid() is not null);
```

- [ ] **Step 2: Apply the migration**

```bash
npx supabase db reset
```

Expected: output ends with "Finished supabase db reset" and no SQL errors.

- [ ] **Step 3: Verify schema applied**

```bash
npx supabase db execute --sql "select table_name from information_schema.tables where table_schema = 'public' order by table_name;"
```

Expected: lists all 8 tables (`inspection_checklist_items`, `inspection_photos`, `inspections`, `intakes`, `job_card_tasks`, `job_cards`, `profiles`, `vehicles`).

- [ ] **Step 4: Commit**

```bash
git add supabase/
git commit -m "feat: add database schema, RLS policies, and storage bucket"
```

---

### Task 3: Supabase client modules and hand-authored types

**Files:**
- Create: `src/lib/supabase/database.types.ts`
- Create: `src/lib/supabase/client.ts`
- Create: `src/lib/supabase/server.ts`

**Interfaces:**
- Consumes: schema from Task 2
- Produces: `createClient()` (browser, from `client.ts`) and `async createClient()` (server, from `server.ts`), both typed `SupabaseClient<Database>`. All later tasks import from these two files, never instantiate Supabase clients directly.

- [ ] **Step 1: Hand-author matching database types**

Create `src/lib/supabase/database.types.ts`:

```ts
export type UserRole = 'intake_inspector' | 'workshop_manager' | 'technician';
export type TaskStatus = 'pending' | 'in_progress' | 'done';
export type JobCardStatus = 'open' | 'in_progress' | 'completed' | 'closed';
export type ChecklistItemStatus = 'ok' | 'issue';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; name: string; role: UserRole; created_at: string };
        Insert: { id: string; name: string; role: UserRole };
        Update: Partial<{ name: string; role: UserRole }>;
      };
      vehicles: {
        Row: { id: string; registration_number: string; model: string; qr_code_value: string; created_at: string };
        Insert: { registration_number: string; model: string; qr_code_value: string };
        Update: Partial<{ registration_number: string; model: string; qr_code_value: string }>;
      };
      intakes: {
        Row: { id: string; vehicle_id: string; scanned_by: string; odometer_km: number; arrived_at: string };
        Insert: { vehicle_id: string; scanned_by: string; odometer_km: number };
        Update: never;
      };
      inspections: {
        Row: { id: string; intake_id: string; inspector_id: string; notes: string; created_at: string };
        Insert: { intake_id: string; inspector_id: string; notes: string };
        Update: never;
      };
      inspection_checklist_items: {
        Row: { id: string; inspection_id: string; item_name: string; status: ChecklistItemStatus; notes: string };
        Insert: { inspection_id: string; item_name: string; status: ChecklistItemStatus; notes: string };
        Update: never;
      };
      inspection_photos: {
        Row: { id: string; inspection_id: string; url: string };
        Insert: { inspection_id: string; url: string };
        Update: never;
      };
      job_cards: {
        Row: { id: string; intake_id: string; created_by: string; status: JobCardStatus; created_at: string };
        Insert: { intake_id: string; created_by: string; status?: JobCardStatus };
        Update: Partial<{ status: JobCardStatus }>;
      };
      job_card_tasks: {
        Row: {
          id: string; job_card_id: string; description: string; assigned_to: string;
          status: TaskStatus; parts_cost: number; labor_cost: number; updated_at: string;
        };
        Insert: { job_card_id: string; description: string; assigned_to: string };
        Update: Partial<{ parts_cost: number; labor_cost: number; status: TaskStatus }>;
      };
    };
  };
}
```

- [ ] **Step 2: Add the browser client**

Create `src/lib/supabase/client.ts`:

```ts
import { createBrowserClient } from '@supabase/ssr';
import type { Database } from './database.types';

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
```

- [ ] **Step 3: Add the server client**

Create `src/lib/supabase/server.ts`:

```ts
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from './database.types';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        },
      },
    }
  );
}
```

- [ ] **Step 4: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/supabase/
git commit -m "feat: add typed Supabase browser and server clients"
```

---

### Task 4: Seed script (test users and sample vehicles)

**Files:**
- Create: `scripts/seed.ts`

**Interfaces:**
- Consumes: `createClient` pattern is bypassed here — this script uses the service role key directly (admin operations aren't available through the anon-key clients from Task 3)
- Produces: 3 auth users + profiles (`manager@yougo.test` / `workshop_manager`, `inspector@yougo.test` / `intake_inspector`, `tech@yougo.test` / `technician`, all password `password123`), and 2 vehicles (`WB-01-AB-1234` / QR value `YOUGO-VH-001`, `WB-01-CD-5678` / QR value `YOUGO-VH-002`). Later tasks (auth, Playwright tests) log in as these exact users and reference these exact vehicle QR values.

- [ ] **Step 1: Write the seed script**

Create `scripts/seed.ts`:

```ts
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase/database.types';

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const USERS = [
  { email: 'manager@yougo.test', name: 'Workshop Manager', role: 'workshop_manager' as const },
  { email: 'inspector@yougo.test', name: 'Intake Inspector', role: 'intake_inspector' as const },
  { email: 'tech@yougo.test', name: 'Technician', role: 'technician' as const },
];

async function main() {
  for (const u of USERS) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: 'password123',
      email_confirm: true,
    });
    if (error) throw error;

    const { error: profileError } = await supabase
      .from('profiles')
      .insert({ id: data.user.id, name: u.name, role: u.role });
    if (profileError) throw profileError;

    console.log(`created ${u.role}: ${u.email}`);
  }

  const { error: vehicleError } = await supabase.from('vehicles').insert([
    { registration_number: 'WB-01-AB-1234', model: 'Maruti Eeco', qr_code_value: 'YOUGO-VH-001' },
    { registration_number: 'WB-01-CD-5678', model: 'Tata Ace', qr_code_value: 'YOUGO-VH-002' },
  ]);
  if (vehicleError) throw vehicleError;

  console.log('seeded 2 vehicles');
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
```

- [ ] **Step 2: Run the seed script**

```bash
npm run seed
```

Expected: prints "created workshop_manager: manager@yougo.test", "created intake_inspector: inspector@yougo.test", "created technician: tech@yougo.test", "seeded 2 vehicles".

- [ ] **Step 3: Verify data landed**

```bash
npx supabase db execute --sql "select name, role from profiles order by role;"
```

Expected: 3 rows matching the seeded users.

- [ ] **Step 4: Commit**

```bash
git add scripts/seed.ts
git commit -m "feat: add seed script for test users and sample vehicles"
```

---

### Task 5: Domain logic — task transitions, cost totals, close rules

**Files:**
- Create: `src/lib/domain/jobCard.ts`
- Test: `src/lib/domain/jobCard.test.ts`

**Interfaces:**
- Consumes: `TaskStatus`, `JobCardStatus` types (redeclared locally to keep the module dependency-free of Supabase types; structurally identical to `database.types.ts`)
- Produces: `isValidTaskStatusTransition`, `taskTotalCost`, `jobCardTotalCost`, `allTasksDone`, `deriveJobCardStatus`, `canCloseJobCard` — imported by Task 9 (job card UI) and Task 10 (technician task update action)

- [ ] **Step 1: Write the failing tests**

Create `src/lib/domain/jobCard.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  isValidTaskStatusTransition,
  taskTotalCost,
  jobCardTotalCost,
  allTasksDone,
  deriveJobCardStatus,
  canCloseJobCard,
} from './jobCard';

describe('isValidTaskStatusTransition', () => {
  it('allows forward transitions', () => {
    expect(isValidTaskStatusTransition('pending', 'in_progress')).toBe(true);
    expect(isValidTaskStatusTransition('in_progress', 'done')).toBe(true);
  });
  it('allows moving back a step', () => {
    expect(isValidTaskStatusTransition('in_progress', 'pending')).toBe(true);
  });
  it('rejects skipping a step', () => {
    expect(isValidTaskStatusTransition('pending', 'done')).toBe(false);
  });
  it('rejects no-op transitions', () => {
    expect(isValidTaskStatusTransition('pending', 'pending')).toBe(false);
  });
});

describe('cost totals', () => {
  it('sums parts and labor for one task', () => {
    expect(taskTotalCost({ parts_cost: 150.5, labor_cost: 200 })).toBe(350.5);
  });
  it('sums total cost across all tasks', () => {
    const tasks = [
      { parts_cost: 100, labor_cost: 50 },
      { parts_cost: 20.25, labor_cost: 10 },
    ];
    expect(jobCardTotalCost(tasks)).toBe(180.25);
  });
});

describe('allTasksDone', () => {
  it('is false for an empty task list', () => {
    expect(allTasksDone([])).toBe(false);
  });
  it('is false when any task is not done', () => {
    expect(allTasksDone([{ status: 'done' }, { status: 'pending' }])).toBe(false);
  });
  it('is true when every task is done', () => {
    expect(allTasksDone([{ status: 'done' }, { status: 'done' }])).toBe(true);
  });
});

describe('deriveJobCardStatus', () => {
  it('is open with no tasks', () => {
    expect(deriveJobCardStatus([])).toBe('open');
  });
  it('is open when all tasks are still pending', () => {
    expect(deriveJobCardStatus([{ status: 'pending' }])).toBe('open');
  });
  it('is in_progress when some task has started', () => {
    expect(deriveJobCardStatus([{ status: 'pending' }, { status: 'in_progress' }])).toBe('in_progress');
  });
  it('is completed when every task is done', () => {
    expect(deriveJobCardStatus([{ status: 'done' }, { status: 'done' }])).toBe('completed');
  });
});

describe('canCloseJobCard', () => {
  it('is false if already closed', () => {
    expect(canCloseJobCard('closed', [{ status: 'done' }])).toBe(false);
  });
  it('is false if tasks remain unfinished', () => {
    expect(canCloseJobCard('in_progress', [{ status: 'done' }, { status: 'pending' }])).toBe(false);
  });
  it('is true if every task is done and not already closed', () => {
    expect(canCloseJobCard('completed', [{ status: 'done' }])).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/domain/jobCard.test.ts`
Expected: FAIL — "Cannot find module './jobCard'".

- [ ] **Step 3: Implement the domain module**

Create `src/lib/domain/jobCard.ts`:

```ts
export type TaskStatus = 'pending' | 'in_progress' | 'done';
export type JobCardStatus = 'open' | 'in_progress' | 'completed' | 'closed';

export interface TaskCost {
  parts_cost: number;
  labor_cost: number;
}

export interface TaskLike {
  status: TaskStatus;
}

const TASK_STATUS_ORDER: TaskStatus[] = ['pending', 'in_progress', 'done'];

export function isValidTaskStatusTransition(from: TaskStatus, to: TaskStatus): boolean {
  if (from === to) return false;
  const fromIndex = TASK_STATUS_ORDER.indexOf(from);
  const toIndex = TASK_STATUS_ORDER.indexOf(to);
  return Math.abs(toIndex - fromIndex) === 1;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function taskTotalCost(task: TaskCost): number {
  return round2(task.parts_cost + task.labor_cost);
}

export function jobCardTotalCost(tasks: TaskCost[]): number {
  return round2(tasks.reduce((sum, t) => sum + taskTotalCost(t), 0));
}

export function allTasksDone(tasks: TaskLike[]): boolean {
  return tasks.length > 0 && tasks.every((t) => t.status === 'done');
}

export function deriveJobCardStatus(tasks: TaskLike[]): 'open' | 'in_progress' | 'completed' {
  if (tasks.length === 0) return 'open';
  if (allTasksDone(tasks)) return 'completed';
  if (tasks.some((t) => t.status !== 'pending')) return 'in_progress';
  return 'open';
}

export function canCloseJobCard(currentStatus: JobCardStatus, tasks: TaskLike[]): boolean {
  if (currentStatus === 'closed') return false;
  return allTasksDone(tasks);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/domain/jobCard.test.ts`
Expected: PASS, 13 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/
git commit -m "feat: add job card domain logic with unit tests"
```

---

### Task 6: Auth — login page, middleware, role-based route guards

**Files:**
- Create: `src/middleware.ts`
- Create: `src/app/login/page.tsx`
- Create: `src/lib/actions/auth.ts`
- Create: `src/app/dashboard/layout.tsx`
- Create: `src/app/shopfloor/layout.tsx`
- Test: `tests/e2e/auth.spec.ts`

**Interfaces:**
- Consumes: `createClient` (server) from Task 3, seeded users from Task 4
- Produces: authenticated sessions gated by role; `dashboard/layout.tsx` and `shopfloor/layout.tsx` redirect unauthorized roles to `/login`. Later tasks' pages assume they render inside one of these two guarded layouts.

- [ ] **Step 1: Write the login server action**

Create `src/lib/actions/auth.ts`:

```ts
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function login(formData: FormData) {
  const email = String(formData.get('email'));
  const password = String(formData.get('password'));

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`);
  }

  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user!.id).single();

  if (profile?.role === 'workshop_manager') redirect('/dashboard/inspections');
  redirect('/shopfloor/scan');
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
```

- [ ] **Step 2: Write the login page**

Create `src/app/login/page.tsx`:

```tsx
import { login } from '@/lib/actions/auth';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto mt-20 max-w-sm p-4">
      <h1 className="mb-4 text-xl font-semibold">YouGo Workshop Login</h1>
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      <form action={login} className="flex flex-col gap-3">
        <input name="email" type="email" placeholder="Email" required className="border p-2" />
        <input name="password" type="password" placeholder="Password" required className="border p-2" />
        <button type="submit" className="bg-black p-2 text-white">
          Log in
        </button>
      </form>
    </main>
  );
}
```

- [ ] **Step 3: Write middleware to refresh sessions and require login**

Create `src/middleware.ts`:

```ts
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  const isProtected = request.nextUrl.pathname.startsWith('/dashboard') ||
    request.nextUrl.pathname.startsWith('/shopfloor');

  if (isProtected && !user) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return response;
}

export const config = {
  matcher: ['/dashboard/:path*', '/shopfloor/:path*'],
};
```

- [ ] **Step 4: Write the dashboard role guard layout**

Create `src/app/dashboard/layout.tsx`:

```tsx
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { logout } from '@/lib/actions/auth';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user!.id).single();

  if (profile?.role !== 'workshop_manager') redirect('/login');

  return (
    <div>
      <header className="flex justify-between border-b p-4">
        <span className="font-semibold">YouGo Workshop Dashboard</span>
        <form action={logout}>
          <button type="submit">Log out</button>
        </form>
      </header>
      <main className="p-4">{children}</main>
    </div>
  );
}
```

- [ ] **Step 5: Write the shopfloor role guard layout**

Create `src/app/shopfloor/layout.tsx`:

```tsx
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { logout } from '@/lib/actions/auth';

export default async function ShopfloorLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user!.id).single();

  if (profile?.role !== 'intake_inspector' && profile?.role !== 'technician') redirect('/login');

  return (
    <div>
      <header className="flex justify-between border-b p-4">
        <span className="font-semibold">YouGo Workshop</span>
        <form action={logout}>
          <button type="submit">Log out</button>
        </form>
      </header>
      <main className="p-4">{children}</main>
    </div>
  );
}
```

- [ ] **Step 6: Write the E2E auth test**

Create `tests/e2e/auth.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('workshop manager logs in and lands on inspections dashboard', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'manager@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/dashboard\/inspections/);
});

test('technician logs in and lands on shopfloor', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'tech@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);
});

test('unauthenticated user is redirected to login', async ({ page }) => {
  await page.goto('/dashboard/inspections');
  await expect(page).toHaveURL(/\/login/);
});
```

Note: `/shopfloor/scan` and `/dashboard/inspections` don't exist as pages until Tasks 7–9; this test will fail with a 404 until then. That's expected — re-run it after Task 9 as part of that task's verification, not now.

- [ ] **Step 7: Verify build compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add src/middleware.ts src/app/login/ src/lib/actions/auth.ts src/app/dashboard/layout.tsx src/app/shopfloor/layout.tsx tests/e2e/auth.spec.ts
git commit -m "feat: add login, session middleware, and role-based route guards"
```

---

### Task 7: Vehicle intake — QR scan with manual fallback

**Files:**
- Create: `src/components/QrScanner.tsx`
- Create: `src/lib/actions/intake.ts`
- Create: `src/app/shopfloor/scan/page.tsx`
- Test: `tests/e2e/intake.spec.ts`

**Interfaces:**
- Consumes: `createClient` (server) from Task 3, `vehicles`/`intakes` tables from Task 2
- Produces: `findVehicleByQrValue(qrValue: string)`, `createIntake(vehicleId: string, odometerKm: number)` (redirects to `/shopfloor/inspect/[intakeId]`) — used only within this task, but the intake row it creates is consumed by Task 8

- [ ] **Step 1: Write the intake server actions**

Create `src/lib/actions/intake.ts`:

```ts
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function findVehicleByQrValue(qrValue: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicles')
    .select('id, registration_number, model')
    .eq('qr_code_value', qrValue)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function searchVehiclesByRegistration(query: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicles')
    .select('id, registration_number, model')
    .ilike('registration_number', `%${query}%`)
    .limit(10);
  if (error) throw error;
  return data;
}

export async function createIntake(formData: FormData) {
  const vehicleId = String(formData.get('vehicleId'));
  const odometerKm = Number(formData.get('odometerKm'));

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from('intakes')
    .insert({ vehicle_id: vehicleId, scanned_by: user!.id, odometer_km: odometerKm })
    .select('id')
    .single();
  if (error) throw error;

  redirect(`/shopfloor/inspect/${data.id}`);
}
```

- [ ] **Step 2: Write the QR scanner component**

Create `src/components/QrScanner.tsx`:

```tsx
'use client';

import { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

export function QrScanner({ onScan }: { onScan: (value: string) => void }) {
  const containerId = 'qr-scanner-region';
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    const scanner = new Html5Qrcode(containerId);
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 250 },
        (decodedText) => {
          onScan(decodedText);
          scanner.stop().catch(() => {});
        },
        () => {}
      )
      .catch(() => {
        // Camera unavailable or permission denied — caller falls back to manual entry.
      });

    return () => {
      scanner.stop().catch(() => {});
    };
  }, [onScan]);

  return <div id={containerId} className="w-full max-w-sm" />;
}
```

- [ ] **Step 3: Write the scan page with manual fallback**

Create `src/app/shopfloor/scan/page.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { QrScanner } from '@/components/QrScanner';
import { findVehicleByQrValue, createIntake } from '@/lib/actions/intake';

export default function ScanPage() {
  const [vehicle, setVehicle] = useState<{ id: string; registration_number: string; model: string } | null>(null);
  const [manualQuery, setManualQuery] = useState('');
  const [error, setError] = useState('');

  async function handleScan(qrValue: string) {
    const found = await findVehicleByQrValue(qrValue);
    if (!found) {
      setError(`No vehicle found for code "${qrValue}". Use manual search below.`);
      return;
    }
    setVehicle(found);
  }

  async function handleManualSearch() {
    const found = await findVehicleByQrValue(manualQuery);
    if (!found) {
      setError(`No vehicle found matching "${manualQuery}".`);
      return;
    }
    setVehicle(found);
  }

  if (vehicle) {
    return (
      <form action={createIntake} className="flex max-w-sm flex-col gap-3">
        <input type="hidden" name="vehicleId" value={vehicle.id} />
        <p>
          {vehicle.registration_number} — {vehicle.model}
        </p>
        <label>
          Odometer (km)
          <input name="odometerKm" type="number" min={0} required className="w-full border p-2" />
        </label>
        <button type="submit" className="bg-black p-2 text-white">
          Start Intake
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <QrScanner onScan={handleScan} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex max-w-sm gap-2">
        <input
          value={manualQuery}
          onChange={(e) => setManualQuery(e.target.value)}
          placeholder="Or enter vehicle QR/registration code"
          className="flex-1 border p-2"
        />
        <button onClick={handleManualSearch} className="bg-black px-3 text-white">
          Find
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Write the E2E test (manual-entry path only — camera access isn't available headlessly)**

Create `tests/e2e/intake.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('inspector creates an intake via manual vehicle search', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'inspector@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);

  await page.fill('input[placeholder*="registration"]', 'YOUGO-VH-001');
  await page.click('text=Find');
  await expect(page.locator('text=WB-01-AB-1234')).toBeVisible();

  await page.fill('input[name=odometerKm]', '15230');
  await page.click('text=Start Intake');
  await expect(page).toHaveURL(/\/shopfloor\/inspect\//);
});
```

Note: this depends on `/shopfloor/inspect/[intakeId]` existing (Task 8) to assert the redirect landed correctly — run this test after Task 8, not now.

- [ ] **Step 5: Verify build compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/QrScanner.tsx src/lib/actions/intake.ts src/app/shopfloor/scan/ tests/e2e/intake.spec.ts
git commit -m "feat: add QR-based vehicle intake with manual search fallback"
```

---

### Task 8: Inspection form — checklist, notes, photos

**Files:**
- Create: `src/components/ChecklistForm.tsx`
- Create: `src/lib/actions/inspection.ts`
- Create: `src/app/shopfloor/inspect/[intakeId]/page.tsx`

**Interfaces:**
- Consumes: `createClient` (server) from Task 3, `intakes` row from Task 7
- Produces: `createInspection(formData)` — writes `inspections`, `inspection_checklist_items`, uploads to the `inspection-photos` bucket and writes `inspection_photos`. Used only within this task; the inspection row it creates is consumed by Task 9.

- [ ] **Step 1: Define the fixed checklist items**

Create `src/lib/domain/checklist.ts`:

```ts
export const CHECKLIST_ITEMS = [
  'Tires',
  'Brakes',
  'Lights',
  'Engine oil',
  'Coolant',
  'Body/exterior',
  'AC',
  'Battery',
] as const;
```

- [ ] **Step 2: Write the inspection server action**

Create `src/lib/actions/inspection.ts`:

```ts
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CHECKLIST_ITEMS } from '@/lib/domain/checklist';

export async function createInspection(formData: FormData) {
  const intakeId = String(formData.get('intakeId'));
  const notes = String(formData.get('notes') ?? '');

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: inspection, error } = await supabase
    .from('inspections')
    .insert({ intake_id: intakeId, inspector_id: user!.id, notes })
    .select('id')
    .single();
  if (error) throw error;

  const checklistRows = CHECKLIST_ITEMS.map((item) => ({
    inspection_id: inspection.id,
    item_name: item,
    status: (formData.get(`checklist_${item}`) === 'issue' ? 'issue' : 'ok') as 'ok' | 'issue',
    notes: String(formData.get(`checklist_notes_${item}`) ?? ''),
  }));
  const { error: checklistError } = await supabase.from('inspection_checklist_items').insert(checklistRows);
  if (checklistError) throw checklistError;

  const photos = formData.getAll('photos') as File[];
  for (const photo of photos) {
    if (photo.size === 0) continue;
    const path = `${inspection.id}/${crypto.randomUUID()}-${photo.name}`;
    const { error: uploadError } = await supabase.storage.from('inspection-photos').upload(path, photo);
    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage.from('inspection-photos').getPublicUrl(path);
    const { error: photoRowError } = await supabase
      .from('inspection_photos')
      .insert({ inspection_id: inspection.id, url: publicUrl });
    if (photoRowError) throw photoRowError;
  }

  redirect('/shopfloor/scan');
}
```

- [ ] **Step 3: Write the checklist form component**

Create `src/components/ChecklistForm.tsx`:

```tsx
import { CHECKLIST_ITEMS } from '@/lib/domain/checklist';

export function ChecklistForm() {
  return (
    <div className="flex flex-col gap-4">
      {CHECKLIST_ITEMS.map((item) => (
        <fieldset key={item} className="border p-2">
          <legend>{item}</legend>
          <label className="mr-4">
            <input type="radio" name={`checklist_${item}`} value="ok" defaultChecked /> OK
          </label>
          <label>
            <input type="radio" name={`checklist_${item}`} value="issue" /> Issue
          </label>
          <input
            name={`checklist_notes_${item}`}
            placeholder="Notes (optional)"
            className="mt-1 w-full border p-1"
          />
        </fieldset>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Write the inspection page**

Create `src/app/shopfloor/inspect/[intakeId]/page.tsx`:

```tsx
import { ChecklistForm } from '@/components/ChecklistForm';
import { createInspection } from '@/lib/actions/inspection';

export default async function InspectPage({ params }: { params: Promise<{ intakeId: string }> }) {
  const { intakeId } = await params;

  return (
    <form action={createInspection} encType="multipart/form-data" className="flex max-w-md flex-col gap-4">
      <input type="hidden" name="intakeId" value={intakeId} />
      <ChecklistForm />
      <label>
        Notes
        <textarea name="notes" className="w-full border p-2" />
      </label>
      <label>
        Photos
        <input type="file" name="photos" accept="image/*" multiple className="w-full" />
      </label>
      <button type="submit" className="bg-black p-2 text-white">
        Submit Inspection
      </button>
    </form>
  );
}
```

- [ ] **Step 5: Run the intake and auth E2E tests now that the redirect targets exist**

Run: `npm run test:e2e -- tests/e2e/auth.spec.ts tests/e2e/intake.spec.ts`
Expected: all pass (make sure `npm run seed` has been run against a fresh `supabase db reset` first).

- [ ] **Step 6: Commit**

```bash
git add src/components/ChecklistForm.tsx src/lib/actions/inspection.ts src/lib/domain/checklist.ts src/app/shopfloor/inspect/
git commit -m "feat: add vehicle inspection form with checklist, notes, and photos"
```

---

### Task 9: Workshop Manager — inspections list and job card creation

**Files:**
- Create: `src/app/dashboard/inspections/page.tsx`
- Create: `src/app/dashboard/inspections/[inspectionId]/page.tsx`
- Create: `src/lib/actions/jobCard.ts` (creation half only — cost/close actions come in Task 10)
- Test: `tests/e2e/job-card-creation.spec.ts`

**Interfaces:**
- Consumes: `inspections` from Task 8, `profiles` (to list technicians) from Task 2
- Produces: `createJobCardWithTasks(formData)` — used by this task's page; the `job_cards`/`job_card_tasks` rows it creates are consumed by Task 10 and Task 11

- [ ] **Step 1: Write the inspections list page**

Create `src/app/dashboard/inspections/page.tsx`:

```tsx
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export default async function InspectionsPage() {
  const supabase = await createClient();
  const { data: inspections } = await supabase
    .from('inspections')
    .select('id, notes, created_at, intakes(vehicle_id, vehicles(registration_number, model))')
    .order('created_at', { ascending: false });

  return (
    <ul className="flex flex-col gap-2">
      {(inspections ?? []).map((i: any) => (
        <li key={i.id} className="border p-2">
          <Link href={`/dashboard/inspections/${i.id}`}>
            {i.intakes.vehicles.registration_number} — {i.intakes.vehicles.model} (
            {new Date(i.created_at).toLocaleString()})
          </Link>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: Write the job card creation action**

Create `src/lib/actions/jobCard.ts`:

```ts
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function createJobCardWithTasks(formData: FormData) {
  const intakeId = String(formData.get('intakeId'));
  const descriptions = formData.getAll('taskDescription') as string[];
  const assignees = formData.getAll('taskAssignee') as string[];

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: jobCard, error } = await supabase
    .from('job_cards')
    .insert({ intake_id: intakeId, created_by: user!.id })
    .select('id')
    .single();
  if (error) throw error;

  const tasks = descriptions
    .map((description, i) => ({ description, assigned_to: assignees[i] }))
    .filter((t) => t.description.trim() !== '');

  const { error: tasksError } = await supabase
    .from('job_card_tasks')
    .insert(tasks.map((t) => ({ job_card_id: jobCard.id, description: t.description, assigned_to: t.assigned_to })));
  if (tasksError) throw tasksError;

  redirect(`/dashboard/job-cards/${jobCard.id}`);
}
```

- [ ] **Step 3: Write the inspection detail + job card creation page**

Create `src/app/dashboard/inspections/[inspectionId]/page.tsx`:

```tsx
import { createClient } from '@/lib/supabase/server';
import { createJobCardWithTasks } from '@/lib/actions/jobCard';

export default async function InspectionDetailPage({
  params,
}: {
  params: Promise<{ inspectionId: string }>;
}) {
  const { inspectionId } = await params;
  const supabase = await createClient();

  const { data: inspection } = await supabase
    .from('inspections')
    .select('id, notes, intake_id, inspection_checklist_items(item_name, status, notes), inspection_photos(url)')
    .eq('id', inspectionId)
    .single();

  const { data: technicians } = await supabase.from('profiles').select('id, name').eq('role', 'technician');

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="font-semibold">Checklist</h2>
        <ul>
          {inspection?.inspection_checklist_items.map((c: any) => (
            <li key={c.item_name}>
              {c.item_name}: {c.status} {c.notes && `— ${c.notes}`}
            </li>
          ))}
        </ul>
        <p>Notes: {inspection?.notes}</p>
      </section>

      <form action={createJobCardWithTasks} className="flex flex-col gap-3">
        <input type="hidden" name="intakeId" value={inspection?.intake_id} />
        <h2 className="font-semibold">Create Job Card</h2>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-2">
            <input name="taskDescription" placeholder="Task description" className="flex-1 border p-2" />
            <select name="taskAssignee" className="border p-2">
              <option value="">Assign to…</option>
              {technicians?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        ))}
        <button type="submit" className="bg-black p-2 text-white">
          Create Job Card
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 4: Write the E2E test**

Create `tests/e2e/job-card-creation.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('workshop manager creates a job card with an assigned task', async ({ page }) => {
  // Set up: job card creation starts from an existing inspection, and nothing
  // earlier in the suite submits a completed one — create it here first, as
  // the inspector.
  await page.goto('/login');
  await page.fill('input[name=email]', 'inspector@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);

  await page.fill('input[placeholder*="registration"]', 'YOUGO-VH-001');
  await page.click('text=Find');
  await page.fill('input[name=odometerKm]', '10000');
  await page.click('text=Start Intake');
  await expect(page).toHaveURL(/\/shopfloor\/inspect\//);
  await page.click('text=Submit Inspection');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);

  // Now act as the workshop manager and turn that inspection into a job card.
  await page.goto('/login');
  await page.fill('input[name=email]', 'manager@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/dashboard\/inspections/);

  await page.click('ul li a >> nth=0');
  await page.fill('input[name=taskDescription] >> nth=0', 'Replace brake pads');
  await page.selectOption('select[name=taskAssignee] >> nth=0', { label: 'Technician' });
  await page.click('text=Create Job Card');

  await expect(page).toHaveURL(/\/dashboard\/job-cards\//);
  await expect(page.locator('text=Replace brake pads')).toBeVisible();
});
```

Note: this test is self-contained (creates its own inspection). It still asserts task detail rendering on the job card detail page, which Task 10 builds — run it after Task 10, not now.

- [ ] **Step 5: Verify build compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/app/dashboard/inspections/ src/lib/actions/jobCard.ts tests/e2e/job-card-creation.spec.ts
git commit -m "feat: add inspections list and job card creation with task assignment"
```

---

### Task 10: Workshop Manager — job card detail, cost entry, close

**Files:**
- Modify: `src/lib/actions/jobCard.ts` — add `updateTaskCost`, `closeJobCard`
- Create: `src/app/dashboard/job-cards/page.tsx`
- Create: `src/app/dashboard/job-cards/[jobCardId]/page.tsx`

**Interfaces:**
- Consumes: `job_cards`/`job_card_tasks` from Task 9, `canCloseJobCard`/`jobCardTotalCost`/`taskTotalCost` from Task 5
- Produces: job card detail page rendering task list with cost inputs and a close button; this is the page Task 9's E2E test asserts against

- [ ] **Step 1: Add cost and close actions**

Append to `src/lib/actions/jobCard.ts`:

```ts
export async function updateTaskCost(formData: FormData) {
  const taskId = String(formData.get('taskId'));
  const jobCardId = String(formData.get('jobCardId'));
  const partsCost = Number(formData.get('partsCost'));
  const laborCost = Number(formData.get('laborCost'));

  const supabase = await createClient();
  const { error } = await supabase
    .from('job_card_tasks')
    .update({ parts_cost: partsCost, labor_cost: laborCost })
    .eq('id', taskId);
  if (error) throw error;

  revalidatePath(`/dashboard/job-cards/${jobCardId}`);
}

export async function closeJobCard(formData: FormData) {
  const jobCardId = String(formData.get('jobCardId'));
  const supabase = await createClient();

  const { data: tasks, error: tasksError } = await supabase
    .from('job_card_tasks')
    .select('status')
    .eq('job_card_id', jobCardId);
  if (tasksError) throw tasksError;

  if (!allTasksDone(tasks ?? [])) {
    throw new Error('Cannot close a job card with unfinished tasks');
  }

  const { error } = await supabase.from('job_cards').update({ status: 'closed' }).eq('id', jobCardId);
  if (error) throw error;

  revalidatePath(`/dashboard/job-cards/${jobCardId}`);
}
```

Add these imports at the top of `src/lib/actions/jobCard.ts`:

```ts
import { revalidatePath } from 'next/cache';
import { allTasksDone } from '@/lib/domain/jobCard';
```

- [ ] **Step 2: Write the job cards list page**

Create `src/app/dashboard/job-cards/page.tsx`:

```tsx
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { deriveJobCardStatus } from '@/lib/domain/jobCard';

export default async function JobCardsPage() {
  const supabase = await createClient();
  const { data: jobCards } = await supabase
    .from('job_cards')
    .select('id, status, created_at, intakes(vehicles(registration_number)), job_card_tasks(status)')
    .order('created_at', { ascending: false });

  return (
    <ul className="flex flex-col gap-2">
      {(jobCards ?? []).map((jc: any) => {
        const displayStatus = jc.status === 'closed' ? 'closed' : deriveJobCardStatus(jc.job_card_tasks);
        return (
          <li key={jc.id} className="border p-2">
            <Link href={`/dashboard/job-cards/${jc.id}`}>
              {jc.intakes.vehicles.registration_number} — {displayStatus}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
```

Note: `job_cards.status` is only ever persisted as `'open'` or `'closed'` in the database — the intermediate `'in_progress'`/`'completed'` states are computed for display via `deriveJobCardStatus(tasks)`, not stored. This keeps a single source of truth (task statuses) instead of syncing two places.

- [ ] **Step 3: Write the job card detail page**

Create `src/app/dashboard/job-cards/[jobCardId]/page.tsx`:

```tsx
import { createClient } from '@/lib/supabase/server';
import { updateTaskCost, closeJobCard } from '@/lib/actions/jobCard';
import { canCloseJobCard, jobCardTotalCost, deriveJobCardStatus } from '@/lib/domain/jobCard';

export default async function JobCardDetailPage({
  params,
}: {
  params: Promise<{ jobCardId: string }>;
}) {
  const { jobCardId } = await params;
  const supabase = await createClient();

  const { data: jobCard } = await supabase.from('job_cards').select('id, status').eq('id', jobCardId).single();
  const { data: tasks } = await supabase
    .from('job_card_tasks')
    .select('id, description, status, parts_cost, labor_cost, profiles(name)')
    .eq('job_card_id', jobCardId);

  const taskList = tasks ?? [];
  const canClose = jobCard ? canCloseJobCard(jobCard.status, taskList) : false;
  const displayStatus = jobCard?.status === 'closed' ? 'closed' : deriveJobCardStatus(taskList);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-semibold">Job Card — {displayStatus}</h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="border p-2 text-left">Task</th>
            <th className="border p-2 text-left">Assigned to</th>
            <th className="border p-2 text-left">Status</th>
            <th className="border p-2 text-left">Parts cost</th>
            <th className="border p-2 text-left">Labor cost</th>
          </tr>
        </thead>
        <tbody>
          {taskList.map((t: any) => (
            <tr key={t.id}>
              <td className="border p-2">{t.description}</td>
              <td className="border p-2">{t.profiles.name}</td>
              <td className="border p-2">{t.status}</td>
              <td className="border p-2" colSpan={2}>
                <form action={updateTaskCost} className="flex gap-2">
                  <input type="hidden" name="taskId" value={t.id} />
                  <input type="hidden" name="jobCardId" value={jobCardId} />
                  <input name="partsCost" type="number" step="0.01" defaultValue={t.parts_cost} className="w-24 border p-1" />
                  <input name="laborCost" type="number" step="0.01" defaultValue={t.labor_cost} className="w-24 border p-1" />
                  <button type="submit">Save</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-semibold">Total: ₹{jobCardTotalCost(taskList)}</p>
      {canClose && (
        <form action={closeJobCard}>
          <input type="hidden" name="jobCardId" value={jobCardId} />
          <button type="submit" className="bg-black p-2 text-white">
            Close Job Card
          </button>
        </form>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run the job card creation E2E test now that the detail page exists**

Run: `npm run test:e2e -- tests/e2e/job-card-creation.spec.ts`
Expected: passes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/actions/jobCard.ts src/app/dashboard/job-cards/
git commit -m "feat: add job card detail page with per-task cost entry and close action"
```

---

### Task 11: Technician — my tasks list and status update

**Files:**
- Create: `src/lib/actions/tasks.ts`
- Create: `src/app/shopfloor/my-tasks/page.tsx`
- Create: `src/app/shopfloor/my-tasks/[taskId]/page.tsx`
- Test: `tests/e2e/technician-tasks.spec.ts`

**Interfaces:**
- Consumes: `update_own_task_status` RPC from Task 2, `isValidTaskStatusTransition` from Task 5, `job_card_tasks` from Task 9
- Produces: `updateTaskStatus(formData)` — terminal task in the workflow chain; nothing downstream depends on it

- [ ] **Step 1: Write the task status update action**

Create `src/lib/actions/tasks.ts`:

```ts
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isValidTaskStatusTransition, type TaskStatus } from '@/lib/domain/jobCard';

export async function updateTaskStatus(formData: FormData) {
  const taskId = String(formData.get('taskId'));
  const currentStatus = String(formData.get('currentStatus')) as TaskStatus;
  const newStatus = String(formData.get('newStatus')) as TaskStatus;

  if (!isValidTaskStatusTransition(currentStatus, newStatus)) {
    throw new Error(`Cannot move task from ${currentStatus} to ${newStatus}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('update_own_task_status', {
    p_task_id: taskId,
    p_status: newStatus,
  });
  if (error) throw error;

  redirect('/shopfloor/my-tasks');
}
```

- [ ] **Step 2: Write the my-tasks list page**

Create `src/app/shopfloor/my-tasks/page.tsx`:

```tsx
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export default async function MyTasksPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: tasks } = await supabase
    .from('job_card_tasks')
    .select('id, description, status')
    .eq('assigned_to', user!.id)
    .order('updated_at', { ascending: false });

  return (
    <ul className="flex flex-col gap-2">
      {(tasks ?? []).map((t) => (
        <li key={t.id} className="border p-2">
          <Link href={`/shopfloor/my-tasks/${t.id}`}>
            {t.description} — {t.status}
          </Link>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 3: Write the task detail page with status buttons**

Create `src/app/shopfloor/my-tasks/[taskId]/page.tsx`:

```tsx
import { createClient } from '@/lib/supabase/server';
import { updateTaskStatus } from '@/lib/actions/tasks';

const NEXT_STATUS: Record<string, string | null> = {
  pending: 'in_progress',
  in_progress: 'done',
  done: null,
};

export default async function TaskDetailPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  const supabase = await createClient();

  const { data: task } = await supabase
    .from('job_card_tasks')
    .select('id, description, status')
    .eq('id', taskId)
    .single();

  const nextStatus = task ? NEXT_STATUS[task.status] : null;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-semibold">{task?.description}</h2>
      <p>Status: {task?.status}</p>
      {nextStatus && (
        <form action={updateTaskStatus}>
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="currentStatus" value={task?.status} />
          <input type="hidden" name="newStatus" value={nextStatus} />
          <button type="submit" className="bg-black p-2 text-white">
            Mark as {nextStatus.replace('_', ' ')}
          </button>
        </form>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Write the E2E test**

Create `tests/e2e/technician-tasks.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('technician advances an assigned task from pending to in_progress', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'tech@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);

  await page.goto('/shopfloor/my-tasks');
  await page.click('ul li a >> nth=0');
  await expect(page.locator('text=Status: pending')).toBeVisible();

  await page.click('text=Mark as in progress');
  await expect(page).toHaveURL(/\/shopfloor\/my-tasks$/);
});
```

Note: requires a task already assigned to `tech@yougo.test` (created via the Task 9/10 flow) — run after Task 10.

- [ ] **Step 5: Verify build compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/actions/tasks.ts src/app/shopfloor/my-tasks/ tests/e2e/technician-tasks.spec.ts
git commit -m "feat: add technician my-tasks view with status updates"
```

---

### Task 12: PWA installability

**Files:**
- Modify: `next.config.mjs`
- Create: `public/manifest.json`
- Create: `public/icons/icon-192.png`, `public/icons/icon-512.png`
- Modify: `src/app/layout.tsx`

**Interfaces:**
- Consumes: nothing
- Produces: installable PWA metadata; no other task depends on this one

- [ ] **Step 1: Wire Serwist into the Next.js config**

Replace contents of `next.config.mjs`:

```js
import withSerwistInit from '@serwist/next';

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
});

/** @type {import('next').NextConfig} */
const nextConfig = {};

export default withSerwist(nextConfig);
```

- [ ] **Step 2: Add the service worker source**

Create `src/app/sw.ts`:

```ts
import { defaultCache } from '@serwist/next/worker';
import { installSerwist } from '@serwist/sw';

declare const self: ServiceWorkerGlobalScope;

installSerwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: defaultCache,
});
```

- [ ] **Step 3: Add the manifest**

Create `public/manifest.json`:

```json
{
  "name": "YouGo Workshop",
  "short_name": "YouGo Workshop",
  "start_url": "/shopfloor/scan",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#000000",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

- [ ] **Step 4: Add placeholder icons**

Generate two square PNG icons (192×192 and 512×512, YouGo's logo or a plain placeholder) and save them as `public/icons/icon-192.png` and `public/icons/icon-512.png`. Swap in real branded icons before this goes beyond POC use.

- [ ] **Step 5: Link the manifest in the root layout**

Edit `src/app/layout.tsx` — add to the `metadata` export:

```ts
export const metadata = {
  title: 'YouGo Workshop',
  manifest: '/manifest.json',
};
```

- [ ] **Step 6: Verify the production build succeeds**

```bash
npm run build
```

Expected: build succeeds, and `public/sw.js` is generated.

- [ ] **Step 7: Manual verification (not automatable in this POC)**

Run `npm run build && npm run start`, open `http://localhost:3000/shopfloor/scan` on a phone on the same network, and confirm the browser offers "Add to Home Screen" / install. Note the result in the PR description — this step can't be asserted by Playwright since installability isn't exposed to automated browsers.

- [ ] **Step 8: Commit**

```bash
git add next.config.mjs public/manifest.json public/icons/ src/app/sw.ts src/app/layout.tsx
git commit -m "feat: make shopfloor app installable as a PWA"
```

---

### Task 13: Full end-to-end happy-path test

**Files:**
- Create: `tests/e2e/happy-path.spec.ts`

**Interfaces:**
- Consumes: every screen and action from Tasks 6–11
- Produces: nothing further downstream — this is the final verification task

- [ ] **Step 1: Write the full-chain E2E test**

Create `tests/e2e/happy-path.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('full flow: scan → inspect → job card → assign → complete → close', async ({ browser }) => {
  const inspectorPage = await (await browser.newContext()).newPage();
  await inspectorPage.goto('/login');
  await inspectorPage.fill('input[name=email]', 'inspector@yougo.test');
  await inspectorPage.fill('input[name=password]', 'password123');
  await inspectorPage.click('button[type=submit]');

  await inspectorPage.fill('input[placeholder*="registration"]', 'YOUGO-VH-002');
  await inspectorPage.click('text=Find');
  await inspectorPage.fill('input[name=odometerKm]', '42000');
  await inspectorPage.click('text=Start Intake');
  await expect(inspectorPage).toHaveURL(/\/shopfloor\/inspect\//);

  await inspectorPage.fill('textarea[name=notes]', 'Minor brake noise reported by driver.');
  await inspectorPage.click('text=Submit Inspection');
  await expect(inspectorPage).toHaveURL(/\/shopfloor\/scan/);

  const managerPage = await (await browser.newContext()).newPage();
  await managerPage.goto('/login');
  await managerPage.fill('input[name=email]', 'manager@yougo.test');
  await managerPage.fill('input[name=password]', 'password123');
  await managerPage.click('button[type=submit]');

  await managerPage.click('ul li a >> nth=0');
  await managerPage.fill('input[name=taskDescription] >> nth=0', 'Inspect and replace brake pads');
  await managerPage.selectOption('select[name=taskAssignee] >> nth=0', { label: 'Technician' });
  await managerPage.click('text=Create Job Card');
  await expect(managerPage).toHaveURL(/\/dashboard\/job-cards\//);

  await managerPage.fill('input[name=partsCost]', '450');
  await managerPage.fill('input[name=laborCost]', '150');
  await managerPage.click('text=Save');
  await expect(managerPage.locator('text=Total: ₹600')).toBeVisible();

  const techPage = await (await browser.newContext()).newPage();
  await techPage.goto('/login');
  await techPage.fill('input[name=email]', 'tech@yougo.test');
  await techPage.fill('input[name=password]', 'password123');
  await techPage.click('button[type=submit]');

  await techPage.goto('/shopfloor/my-tasks');
  await techPage.click('ul li a >> nth=0');
  await techPage.click('text=Mark as in progress');
  await techPage.goto('/shopfloor/my-tasks');
  await techPage.click('ul li a >> nth=0');
  await techPage.click('text=Mark as done');

  await managerPage.reload();
  await expect(managerPage.locator('text=Close Job Card')).toBeVisible();
  await managerPage.click('text=Close Job Card');
  await expect(managerPage.locator('text=closed')).toBeVisible();
});
```

- [ ] **Step 2: Reset the database and re-seed for a clean run**

```bash
npx supabase db reset
npm run seed
```

- [ ] **Step 3: Run the full E2E suite**

```bash
npm run test:e2e
```

Expected: all specs pass, including `happy-path.spec.ts`.

- [ ] **Step 4: Run the full unit suite one more time**

```bash
npm run test:unit
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/happy-path.spec.ts
git commit -m "test: add full end-to-end happy-path test for the intake-to-close flow"
```
