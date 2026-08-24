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

-- The seed script (scripts/seed.ts) writes profiles and vehicles directly using the
-- service_role key, bypassing RLS but still subject to base table grants. New tables
-- in this migration don't inherit service_role's default privileges automatically, so
-- grant exactly what the seed script needs, nothing broader.
grant insert on profiles to service_role;
grant insert on vehicles to service_role;

-- RLS policies only restrict *rows* — Postgres still requires the base table-level
-- GRANT before a role can attempt an operation at all. Tables created in this
-- migration don't inherit the `authenticated` role's default privileges
-- automatically, so grant broadly here and let the RLS policies above (already
-- reviewed) do the actual fine-grained access control, matching Supabase's own
-- standard project convention.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

-- Storage

insert into storage.buckets (id, name, public) values ('inspection-photos', 'inspection-photos', false);

create policy "inspection photos: staff can upload" on storage.objects for insert
  with check (bucket_id = 'inspection-photos' and auth.uid() is not null);
create policy "inspection photos: staff can read" on storage.objects for select
  using (bucket_id = 'inspection-photos' and auth.uid() is not null);
