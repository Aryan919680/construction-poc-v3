-- Flat six-week planning for the Construction POC.
-- Uses Supabase/Postgres directly. No separate application server is required.

begin;

create extension if not exists pgcrypto;

create table if not exists public.flat_constructions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  tower text not null,
  floor text not null,
  flat_number text not null,
  flat_type text,
  area numeric(14, 3),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint flat_constructions_area_check check (area is null or area > 0)
);

create unique index if not exists uq_flat_constructions_location
  on public.flat_constructions (
    project_id,
    lower(btrim(tower)),
    lower(btrim(floor)),
    lower(btrim(flat_number))
  );

create index if not exists idx_flat_constructions_project
  on public.flat_constructions(project_id, created_at desc);

create table if not exists public.flat_six_week_plans (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  flat_id uuid not null references public.flat_constructions(id) on delete cascade,
  name text not null,
  start_date date not null,
  end_date date not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint flat_six_week_plan_dates_check check (end_date >= start_date)
);

create index if not exists idx_flat_six_week_plans_flat
  on public.flat_six_week_plans(flat_id, start_date desc);

create table if not exists public.flat_plan_activities (
  id uuid primary key default gen_random_uuid(),
  flat_six_week_plan_id uuid not null references public.flat_six_week_plans(id) on delete cascade,
  category text not null,
  contractor_id uuid references public.contractors(id) on delete set null,
  trade text not null,
  trade_activity text not null,
  unit text not null,
  estimated_quantity numeric(14, 3) not null,
  remaining_quantity numeric(14, 3) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint flat_activity_estimated_quantity_check check (estimated_quantity > 0),
  constraint flat_activity_remaining_quantity_check check (
    remaining_quantity >= 0 and remaining_quantity <= estimated_quantity
  )
);

create index if not exists idx_flat_plan_activities_plan
  on public.flat_plan_activities(flat_six_week_plan_id);

create table if not exists public.flat_weekly_plans (
  id uuid primary key default gen_random_uuid(),
  flat_six_week_plan_id uuid not null references public.flat_six_week_plans(id) on delete cascade,
  activity_id uuid not null references public.flat_plan_activities(id) on delete restrict,
  week_number integer not null,
  task_id text not null,
  category text not null,
  contractor_id uuid references public.contractors(id) on delete set null,
  trade text not null,
  trade_activity text not null,
  unit text not null,
  estimated_quantity numeric(14, 3) not null,
  remaining_quantity numeric(14, 3) not null,
  constraint_text text not null default '',
  status text not null default 'pending',
  assigned_to_engineer boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint flat_weekly_week_number_check check (week_number between 1 and 6),
  constraint flat_weekly_estimated_quantity_check check (estimated_quantity > 0),
  constraint flat_weekly_remaining_quantity_check check (
    remaining_quantity >= 0 and remaining_quantity <= estimated_quantity
  ),
  constraint flat_weekly_status_check check (
    status in ('pending', 'assigned', 'forwarded', 'logged', 'submitted', 'validated', 'confirmed')
  )
);

create index if not exists idx_flat_weekly_plans_plan
  on public.flat_weekly_plans(flat_six_week_plan_id, week_number);
create index if not exists idx_flat_weekly_plans_activity
  on public.flat_weekly_plans(activity_id);

create table if not exists public.flat_daily_plans (
  id uuid primary key default gen_random_uuid(),
  flat_weekly_plan_id uuid not null references public.flat_weekly_plans(id) on delete cascade,
  day_number integer not null,
  date date not null,
  planned_quantity numeric(14, 3) not null,
  unit text not null,
  constraint_text text not null default '',
  engineer_note text,
  completed_quantity numeric(14, 3),
  remaining_quantity numeric(14, 3),
  is_done boolean,
  supervisor_note text,
  constraint_log text,
  validated_by_engineer boolean not null default false,
  confirmed_by_admin boolean not null default false,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint flat_daily_day_number_check check (day_number between 1 and 7),
  constraint flat_daily_planned_quantity_check check (planned_quantity > 0),
  constraint flat_daily_completed_quantity_check check (
    completed_quantity is null or (
      completed_quantity >= 0 and completed_quantity <= planned_quantity
    )
  ),
  constraint flat_daily_remaining_quantity_check check (
    remaining_quantity is null or (
      remaining_quantity >= 0 and remaining_quantity <= planned_quantity
    )
  ),
  constraint flat_daily_status_check check (
    status in ('pending', 'assigned', 'forwarded', 'logged', 'submitted', 'validated', 'confirmed')
  ),
  constraint uq_flat_daily_plan_date unique(flat_weekly_plan_id, date)
);

create index if not exists idx_flat_daily_plans_weekly
  on public.flat_daily_plans(flat_weekly_plan_id, date);
create index if not exists idx_flat_daily_plans_status
  on public.flat_daily_plans(status, date);

create table if not exists public.flat_recovery_tickets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  flat_id uuid not null references public.flat_constructions(id) on delete cascade,
  flat_six_week_plan_id uuid not null references public.flat_six_week_plans(id) on delete cascade,
  flat_weekly_plan_id uuid not null references public.flat_weekly_plans(id) on delete cascade,
  flat_daily_plan_id uuid not null references public.flat_daily_plans(id) on delete cascade,
  trade_name text not null,
  task_id text not null,
  date date not null,
  target_quantity numeric(14, 3) not null,
  completed_quantity numeric(14, 3) not null,
  shortfall_quantity numeric(14, 3) not null,
  recovery_id text not null,
  contractor_id uuid references public.contractors(id) on delete set null,
  unit text not null,
  rov text not null default '',
  recovery_deadline date,
  contractor_statement text,
  assigned_to text not null default 'engineer',
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_flat_ticket_daily unique(flat_daily_plan_id),
  constraint uq_flat_ticket_recovery unique(recovery_id),
  constraint flat_ticket_quantities_check check (
    target_quantity > 0
    and completed_quantity >= 0
    and completed_quantity <= target_quantity
    and shortfall_quantity >= 0
  ),
  constraint flat_ticket_assigned_to_check check (assigned_to = 'engineer'),
  constraint flat_ticket_status_check check (status in ('open', 'in-progress', 'closed'))
);

create index if not exists idx_flat_recovery_tickets_project
  on public.flat_recovery_tickets(project_id, status);
create index if not exists idx_flat_recovery_tickets_flat
  on public.flat_recovery_tickets(flat_id, status);

create or replace function public.set_flat_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_flat_constructions_updated_at on public.flat_constructions;
create trigger set_flat_constructions_updated_at
before update on public.flat_constructions
for each row execute function public.set_flat_updated_at();

drop trigger if exists set_flat_six_week_plans_updated_at on public.flat_six_week_plans;
create trigger set_flat_six_week_plans_updated_at
before update on public.flat_six_week_plans
for each row execute function public.set_flat_updated_at();

drop trigger if exists set_flat_plan_activities_updated_at on public.flat_plan_activities;
create trigger set_flat_plan_activities_updated_at
before update on public.flat_plan_activities
for each row execute function public.set_flat_updated_at();

drop trigger if exists set_flat_weekly_plans_updated_at on public.flat_weekly_plans;
create trigger set_flat_weekly_plans_updated_at
before update on public.flat_weekly_plans
for each row execute function public.set_flat_updated_at();

drop trigger if exists set_flat_daily_plans_updated_at on public.flat_daily_plans;
create trigger set_flat_daily_plans_updated_at
before update on public.flat_daily_plans
for each row execute function public.set_flat_updated_at();

drop trigger if exists set_flat_recovery_tickets_updated_at on public.flat_recovery_tickets;
create trigger set_flat_recovery_tickets_updated_at
before update on public.flat_recovery_tickets
for each row execute function public.set_flat_updated_at();

-- Reuse the same project ownership model already used by the existing planner.
create or replace function public.can_access_flat_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.projects p
      where p.id = p_project_id
    );
$$;

revoke all on function public.can_access_flat_project(uuid) from public;
grant execute on function public.can_access_flat_project(uuid) to authenticated;

alter table public.flat_constructions enable row level security;
alter table public.flat_six_week_plans enable row level security;
alter table public.flat_plan_activities enable row level security;
alter table public.flat_weekly_plans enable row level security;
alter table public.flat_daily_plans enable row level security;
alter table public.flat_recovery_tickets enable row level security;

drop policy if exists flat_constructions_access on public.flat_constructions;
create policy flat_constructions_access
on public.flat_constructions
for all
to authenticated
using (public.can_access_flat_project(project_id))
with check (public.can_access_flat_project(project_id));

drop policy if exists flat_six_week_plans_access on public.flat_six_week_plans;
create policy flat_six_week_plans_access
on public.flat_six_week_plans
for all
to authenticated
using (public.can_access_flat_project(project_id))
with check (public.can_access_flat_project(project_id));

drop policy if exists flat_plan_activities_access on public.flat_plan_activities;
create policy flat_plan_activities_access
on public.flat_plan_activities
for all
to authenticated
using (
  exists (
    select 1
    from public.flat_six_week_plans p
    where p.id = flat_six_week_plan_id
      and public.can_access_flat_project(p.project_id)
  )
)
with check (
  exists (
    select 1
    from public.flat_six_week_plans p
    where p.id = flat_six_week_plan_id
      and public.can_access_flat_project(p.project_id)
  )
);

drop policy if exists flat_weekly_plans_access on public.flat_weekly_plans;
create policy flat_weekly_plans_access
on public.flat_weekly_plans
for all
to authenticated
using (
  exists (
    select 1
    from public.flat_six_week_plans p
    where p.id = flat_six_week_plan_id
      and public.can_access_flat_project(p.project_id)
  )
)
with check (
  exists (
    select 1
    from public.flat_six_week_plans p
    where p.id = flat_six_week_plan_id
      and public.can_access_flat_project(p.project_id)
  )
);

drop policy if exists flat_daily_plans_access on public.flat_daily_plans;
create policy flat_daily_plans_access
on public.flat_daily_plans
for all
to authenticated
using (
  exists (
    select 1
    from public.flat_weekly_plans w
    join public.flat_six_week_plans p on p.id = w.flat_six_week_plan_id
    where w.id = flat_weekly_plan_id
      and public.can_access_flat_project(p.project_id)
  )
)
with check (
  exists (
    select 1
    from public.flat_weekly_plans w
    join public.flat_six_week_plans p on p.id = w.flat_six_week_plan_id
    where w.id = flat_weekly_plan_id
      and public.can_access_flat_project(p.project_id)
  )
);

drop policy if exists flat_recovery_tickets_access on public.flat_recovery_tickets;
create policy flat_recovery_tickets_access
on public.flat_recovery_tickets
for all
to authenticated
using (public.can_access_flat_project(project_id))
with check (public.can_access_flat_project(project_id));

grant select, insert, update, delete on public.flat_constructions to authenticated;
grant select, insert, update, delete on public.flat_six_week_plans to authenticated;
grant select, insert, update, delete on public.flat_plan_activities to authenticated;
grant select, insert, update, delete on public.flat_weekly_plans to authenticated;
grant select, insert, update, delete on public.flat_daily_plans to authenticated;
grant select, insert, update, delete on public.flat_recovery_tickets to authenticated;

-- Creates the plan and its activities atomically.
create or replace function public.create_flat_six_week_plan(
  p_id uuid,
  p_project_id uuid,
  p_flat_id uuid,
  p_name text,
  p_start_date date,
  p_end_date date,
  p_activities jsonb
)
returns public.flat_six_week_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.flat_six_week_plans%rowtype;
  v_activity jsonb;
begin
  if not public.can_access_flat_project(p_project_id) then
    raise exception 'You do not have access to this project' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.flat_constructions f
    where f.id = p_flat_id and f.project_id = p_project_id
  ) then
    raise exception 'The selected flat does not belong to this project';
  end if;

  if jsonb_typeof(p_activities) <> 'array' or jsonb_array_length(p_activities) = 0 then
    raise exception 'At least one flat activity is required';
  end if;

  insert into public.flat_six_week_plans (
    id, project_id, flat_id, name, start_date, end_date, created_by
  ) values (
    p_id, p_project_id, p_flat_id, btrim(p_name), p_start_date, p_end_date, auth.uid()
  )
  returning * into v_plan;

  for v_activity in select value from jsonb_array_elements(p_activities)
  loop
    insert into public.flat_plan_activities (
      id,
      flat_six_week_plan_id,
      category,
      contractor_id,
      trade,
      trade_activity,
      unit,
      estimated_quantity,
      remaining_quantity
    ) values (
      (v_activity ->> 'id')::uuid,
      p_id,
      v_activity ->> 'category',
      nullif(v_activity ->> 'contractorId', '')::uuid,
      v_activity ->> 'trade',
      v_activity ->> 'tradeActivity',
      v_activity ->> 'unit',
      (v_activity ->> 'estimatedQuantity')::numeric,
      (v_activity ->> 'estimatedQuantity')::numeric
    );
  end loop;

  return v_plan;
end;
$$;

-- Replaces editable plan activities. Activities already used by a weekly plan cannot be removed.
create or replace function public.replace_flat_plan_activities(
  p_plan_id uuid,
  p_activities jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_activity jsonb;
  v_existing public.flat_plan_activities%rowtype;
  v_estimated numeric;
  v_allocated numeric;
begin
  select project_id into v_project_id
  from public.flat_six_week_plans
  where id = p_plan_id;

  if v_project_id is null or not public.can_access_flat_project(v_project_id) then
    raise exception 'Flat plan not found or access denied' using errcode = '42501';
  end if;

  if jsonb_typeof(p_activities) <> 'array' or jsonb_array_length(p_activities) = 0 then
    raise exception 'At least one flat activity is required';
  end if;

  if exists (
    select 1
    from public.flat_plan_activities a
    join public.flat_weekly_plans w on w.activity_id = a.id
    where a.flat_six_week_plan_id = p_plan_id
      and not exists (
        select 1
        from jsonb_array_elements(p_activities) item
        where (item ->> 'id')::uuid = a.id
      )
  ) then
    raise exception 'An activity already allocated to a weekly plan cannot be removed';
  end if;

  delete from public.flat_plan_activities a
  where a.flat_six_week_plan_id = p_plan_id
    and not exists (
      select 1
      from jsonb_array_elements(p_activities) item
      where (item ->> 'id')::uuid = a.id
    );

  for v_activity in select value from jsonb_array_elements(p_activities)
  loop
    v_estimated := (v_activity ->> 'estimatedQuantity')::numeric;

    select a.*
    into v_existing
    from public.flat_plan_activities a
    where a.id = (v_activity ->> 'id')::uuid
      and a.flat_six_week_plan_id = p_plan_id
    for update;

    if found then
      v_allocated := v_existing.estimated_quantity - v_existing.remaining_quantity;

      if v_estimated < v_allocated then
        raise exception 'Estimated quantity cannot be less than the already allocated quantity (%)', v_allocated;
      end if;

      update public.flat_plan_activities
      set category = v_activity ->> 'category',
          contractor_id = nullif(v_activity ->> 'contractorId', '')::uuid,
          trade = v_activity ->> 'trade',
          trade_activity = v_activity ->> 'tradeActivity',
          unit = v_activity ->> 'unit',
          estimated_quantity = v_estimated,
          remaining_quantity = v_estimated - v_allocated
      where id = v_existing.id;
    else
      insert into public.flat_plan_activities (
        id,
        flat_six_week_plan_id,
        category,
        contractor_id,
        trade,
        trade_activity,
        unit,
        estimated_quantity,
        remaining_quantity
      ) values (
        (v_activity ->> 'id')::uuid,
        p_plan_id,
        v_activity ->> 'category',
        nullif(v_activity ->> 'contractorId', '')::uuid,
        v_activity ->> 'trade',
        v_activity ->> 'tradeActivity',
        v_activity ->> 'unit',
        v_estimated,
        v_estimated
      );
    end if;
  end loop;
end;
$$;

-- Updates an activity while preserving its already-allocated quantity.
create or replace function public.update_flat_plan_activity(
  p_activity_id uuid,
  p_category text,
  p_contractor_id uuid,
  p_trade text,
  p_trade_activity text,
  p_unit text,
  p_estimated_quantity numeric
)
returns public.flat_plan_activities
language plpgsql
security definer
set search_path = public
as $$
declare
  v_activity public.flat_plan_activities%rowtype;
  v_project_id uuid;
  v_allocated numeric;
begin
  select a.*
  into v_activity
  from public.flat_plan_activities a
  where a.id = p_activity_id
  for update;

  select p.project_id
  into v_project_id
  from public.flat_six_week_plans p
  where p.id = v_activity.flat_six_week_plan_id;

  if v_activity.id is null or v_project_id is null or not public.can_access_flat_project(v_project_id) then
    raise exception 'Flat activity not found or access denied' using errcode = '42501';
  end if;

  v_allocated := v_activity.estimated_quantity - v_activity.remaining_quantity;

  if p_estimated_quantity < v_allocated then
    raise exception 'Estimated quantity cannot be less than the already allocated quantity (%)', v_allocated;
  end if;

  update public.flat_plan_activities
  set category = p_category,
      contractor_id = p_contractor_id,
      trade = p_trade,
      trade_activity = p_trade_activity,
      unit = p_unit,
      estimated_quantity = p_estimated_quantity,
      remaining_quantity = p_estimated_quantity - v_allocated
  where id = p_activity_id
  returning * into v_activity;

  return v_activity;
end;
$$;

-- Atomic weekly allocation: locks the activity, validates remaining quantity,
-- inserts the weekly plan, and deducts the allocated quantity.
create or replace function public.create_flat_weekly_plan(
  p_id uuid,
  p_flat_six_week_plan_id uuid,
  p_activity_id uuid,
  p_week_number integer,
  p_task_id text,
  p_category text,
  p_contractor_id uuid,
  p_trade text,
  p_trade_activity text,
  p_unit text,
  p_estimated_quantity numeric,
  p_constraint text
)
returns public.flat_weekly_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_activity public.flat_plan_activities%rowtype;
  v_project_id uuid;
  v_weekly public.flat_weekly_plans%rowtype;
begin
  select a.*
  into v_activity
  from public.flat_plan_activities a
  where a.id = p_activity_id
    and a.flat_six_week_plan_id = p_flat_six_week_plan_id
  for update;

  select p.project_id
  into v_project_id
  from public.flat_six_week_plans p
  where p.id = p_flat_six_week_plan_id;

  if v_activity.id is null or v_project_id is null or not public.can_access_flat_project(v_project_id) then
    raise exception 'Flat activity not found or access denied' using errcode = '42501';
  end if;

  if p_estimated_quantity <= 0 then
    raise exception 'Weekly quantity must be greater than zero';
  end if;

  if p_estimated_quantity > v_activity.remaining_quantity then
    raise exception 'Weekly quantity exceeds the remaining activity quantity (%)', v_activity.remaining_quantity;
  end if;

  insert into public.flat_weekly_plans (
    id,
    flat_six_week_plan_id,
    activity_id,
    week_number,
    task_id,
    category,
    contractor_id,
    trade,
    trade_activity,
    unit,
    estimated_quantity,
    remaining_quantity,
    constraint_text,
    status,
    assigned_to_engineer
  ) values (
    p_id,
    p_flat_six_week_plan_id,
    p_activity_id,
    p_week_number,
    p_task_id,
    p_category,
    p_contractor_id,
    p_trade,
    p_trade_activity,
    p_unit,
    p_estimated_quantity,
    p_estimated_quantity,
    coalesce(p_constraint, ''),
    'pending',
    false
  )
  returning * into v_weekly;

  update public.flat_plan_activities
  set remaining_quantity = remaining_quantity - p_estimated_quantity
  where id = p_activity_id;

  return v_weekly;
end;
$$;

create or replace function public.assign_flat_weekly_plan(p_weekly_id uuid)
returns public.flat_weekly_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_weekly public.flat_weekly_plans%rowtype;
begin
  select p.project_id into v_project_id
  from public.flat_weekly_plans w
  join public.flat_six_week_plans p on p.id = w.flat_six_week_plan_id
  where w.id = p_weekly_id;

  if v_project_id is null or not public.can_access_flat_project(v_project_id) then
    raise exception 'Flat weekly plan not found or access denied' using errcode = '42501';
  end if;

  update public.flat_weekly_plans
  set assigned_to_engineer = true,
      status = 'assigned'
  where id = p_weekly_id
  returning * into v_weekly;

  return v_weekly;
end;
$$;

-- Atomic daily allocation: locks the weekly plan and deducts its remaining quantity.
create or replace function public.create_flat_daily_plan(
  p_id uuid,
  p_flat_weekly_plan_id uuid,
  p_day_number integer,
  p_date date,
  p_planned_quantity numeric,
  p_unit text,
  p_constraint text,
  p_engineer_note text
)
returns public.flat_daily_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_weekly public.flat_weekly_plans%rowtype;
  v_project_id uuid;
  v_daily public.flat_daily_plans%rowtype;
begin
  select w.*
  into v_weekly
  from public.flat_weekly_plans w
  where w.id = p_flat_weekly_plan_id
  for update;

  select p.project_id
  into v_project_id
  from public.flat_six_week_plans p
  where p.id = v_weekly.flat_six_week_plan_id;

  if v_weekly.id is null or v_project_id is null or not public.can_access_flat_project(v_project_id) then
    raise exception 'Flat weekly plan not found or access denied' using errcode = '42501';
  end if;

  if not v_weekly.assigned_to_engineer then
    raise exception 'Assign the weekly plan to an engineer before creating daily plans';
  end if;

  if p_planned_quantity <= 0 then
    raise exception 'Daily quantity must be greater than zero';
  end if;

  if p_planned_quantity > v_weekly.remaining_quantity then
    raise exception 'Daily quantity exceeds the remaining weekly quantity (%)', v_weekly.remaining_quantity;
  end if;

  insert into public.flat_daily_plans (
    id,
    flat_weekly_plan_id,
    day_number,
    date,
    planned_quantity,
    unit,
    constraint_text,
    engineer_note,
    status
  ) values (
    p_id,
    p_flat_weekly_plan_id,
    p_day_number,
    p_date,
    p_planned_quantity,
    p_unit,
    coalesce(p_constraint, ''),
    nullif(btrim(coalesce(p_engineer_note, '')), ''),
    'pending'
  )
  returning * into v_daily;

  update public.flat_weekly_plans
  set remaining_quantity = remaining_quantity - p_planned_quantity
  where id = p_flat_weekly_plan_id;

  return v_daily;
end;
$$;

create or replace function public.forward_flat_daily_plan(p_daily_id uuid)
returns public.flat_daily_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_daily public.flat_daily_plans%rowtype;
begin
  select p.project_id into v_project_id
  from public.flat_daily_plans d
  join public.flat_weekly_plans w on w.id = d.flat_weekly_plan_id
  join public.flat_six_week_plans p on p.id = w.flat_six_week_plan_id
  where d.id = p_daily_id;

  if v_project_id is null or not public.can_access_flat_project(v_project_id) then
    raise exception 'Flat daily plan not found or access denied' using errcode = '42501';
  end if;

  update public.flat_daily_plans
  set status = 'forwarded'
  where id = p_daily_id
    and status = 'pending'
  returning * into v_daily;

  if not found then
    raise exception 'Only a pending daily plan can be forwarded';
  end if;

  return v_daily;
end;
$$;

-- Supervisor progress entry and recovery-ticket creation are one transaction.
create or replace function public.log_flat_daily_target(
  p_daily_id uuid,
  p_completed_quantity numeric,
  p_supervisor_note text
)
returns public.flat_daily_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_daily public.flat_daily_plans%rowtype;
  v_weekly public.flat_weekly_plans%rowtype;
  v_plan public.flat_six_week_plans%rowtype;
  v_shortfall numeric;
begin
  select * into v_daily
  from public.flat_daily_plans
  where id = p_daily_id
  for update;

  if not found then
    raise exception 'Flat daily plan not found';
  end if;

  select * into v_weekly
  from public.flat_weekly_plans
  where id = v_daily.flat_weekly_plan_id;

  select * into v_plan
  from public.flat_six_week_plans
  where id = v_weekly.flat_six_week_plan_id;

  if not public.can_access_flat_project(v_plan.project_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if v_daily.status not in ('forwarded', 'logged') then
    raise exception 'Only a forwarded daily plan can be logged';
  end if;

  if p_completed_quantity < 0 or p_completed_quantity > v_daily.planned_quantity then
    raise exception 'Completed quantity must be between 0 and %', v_daily.planned_quantity;
  end if;

  v_shortfall := v_daily.planned_quantity - p_completed_quantity;

  update public.flat_daily_plans
  set completed_quantity = p_completed_quantity,
      remaining_quantity = v_shortfall,
      is_done = p_completed_quantity >= planned_quantity,
      supervisor_note = coalesce(p_supervisor_note, ''),
      status = 'logged'
  where id = p_daily_id
  returning * into v_daily;

  if v_shortfall > 0 then
    insert into public.flat_recovery_tickets (
      id,
      project_id,
      flat_id,
      flat_six_week_plan_id,
      flat_weekly_plan_id,
      flat_daily_plan_id,
      trade_name,
      task_id,
      date,
      target_quantity,
      completed_quantity,
      shortfall_quantity,
      recovery_id,
      contractor_id,
      unit,
      rov,
      assigned_to,
      status
    ) values (
      gen_random_uuid(),
      v_plan.project_id,
      v_plan.flat_id,
      v_plan.id,
      v_weekly.id,
      v_daily.id,
      v_weekly.trade_activity,
      v_weekly.task_id,
      v_daily.date,
      v_daily.planned_quantity,
      p_completed_quantity,
      v_shortfall,
      'FLAT-REC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
      v_weekly.contractor_id,
      v_daily.unit,
      coalesce(p_supervisor_note, ''),
      'engineer',
      'open'
    )
    on conflict (flat_daily_plan_id) do update set
      completed_quantity = excluded.completed_quantity,
      shortfall_quantity = excluded.shortfall_quantity,
      rov = excluded.rov,
      status = case
        when public.flat_recovery_tickets.status = 'closed' then 'open'
        else public.flat_recovery_tickets.status
      end;
  else
    update public.flat_recovery_tickets
    set completed_quantity = p_completed_quantity,
        shortfall_quantity = 0,
        rov = coalesce(p_supervisor_note, ''),
        status = 'closed'
    where flat_daily_plan_id = p_daily_id;
  end if;

  return v_daily;
end;
$$;

create or replace function public.submit_flat_daily_plan(
  p_daily_id uuid,
  p_constraint_log text
)
returns public.flat_daily_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_daily public.flat_daily_plans%rowtype;
begin
  select p.project_id into v_project_id
  from public.flat_daily_plans d
  join public.flat_weekly_plans w on w.id = d.flat_weekly_plan_id
  join public.flat_six_week_plans p on p.id = w.flat_six_week_plan_id
  where d.id = p_daily_id;

  if v_project_id is null or not public.can_access_flat_project(v_project_id) then
    raise exception 'Flat daily plan not found or access denied' using errcode = '42501';
  end if;

  update public.flat_daily_plans
  set status = 'submitted',
      constraint_log = coalesce(p_constraint_log, ''),
      validated_by_engineer = true
  where id = p_daily_id
    and status = 'logged'
  returning * into v_daily;

  if not found then
    raise exception 'Only a logged daily plan can be submitted';
  end if;

  return v_daily;
end;
$$;

create or replace function public.confirm_flat_daily_plan(p_daily_id uuid)
returns public.flat_daily_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_daily public.flat_daily_plans%rowtype;
begin
  select p.project_id into v_project_id
  from public.flat_daily_plans d
  join public.flat_weekly_plans w on w.id = d.flat_weekly_plan_id
  join public.flat_six_week_plans p on p.id = w.flat_six_week_plan_id
  where d.id = p_daily_id;

  if v_project_id is null or not public.can_access_flat_project(v_project_id) then
    raise exception 'Flat daily plan not found or access denied' using errcode = '42501';
  end if;

  update public.flat_daily_plans
  set status = 'confirmed',
      confirmed_by_admin = true
  where id = p_daily_id
    and status = 'submitted'
  returning * into v_daily;

  if not found then
    raise exception 'Only a submitted daily plan can be confirmed';
  end if;

  return v_daily;
end;
$$;

revoke all on function public.create_flat_six_week_plan(uuid, uuid, uuid, text, date, date, jsonb) from public;
revoke all on function public.replace_flat_plan_activities(uuid, jsonb) from public;
revoke all on function public.update_flat_plan_activity(uuid, text, uuid, text, text, text, numeric) from public;
revoke all on function public.create_flat_weekly_plan(uuid, uuid, uuid, integer, text, text, uuid, text, text, text, numeric, text) from public;
revoke all on function public.assign_flat_weekly_plan(uuid) from public;
revoke all on function public.create_flat_daily_plan(uuid, uuid, integer, date, numeric, text, text, text) from public;
revoke all on function public.forward_flat_daily_plan(uuid) from public;
revoke all on function public.log_flat_daily_target(uuid, numeric, text) from public;
revoke all on function public.submit_flat_daily_plan(uuid, text) from public;
revoke all on function public.confirm_flat_daily_plan(uuid) from public;

grant execute on function public.create_flat_six_week_plan(uuid, uuid, uuid, text, date, date, jsonb) to authenticated;
grant execute on function public.replace_flat_plan_activities(uuid, jsonb) to authenticated;
grant execute on function public.update_flat_plan_activity(uuid, text, uuid, text, text, text, numeric) to authenticated;
grant execute on function public.create_flat_weekly_plan(uuid, uuid, uuid, integer, text, text, uuid, text, text, text, numeric, text) to authenticated;
grant execute on function public.assign_flat_weekly_plan(uuid) to authenticated;
grant execute on function public.create_flat_daily_plan(uuid, uuid, integer, date, numeric, text, text, text) to authenticated;
grant execute on function public.forward_flat_daily_plan(uuid) to authenticated;
grant execute on function public.log_flat_daily_target(uuid, numeric, text) to authenticated;
grant execute on function public.submit_flat_daily_plan(uuid, text) to authenticated;
grant execute on function public.confirm_flat_daily_plan(uuid) to authenticated;

commit;
