-- ===========================================================================
-- Water Tracker — bring the database fully up to date.
--
-- ONE FILE. Paste the whole thing into the Supabase SQL Editor and Run.
-- Safe on a brand-new project, safe on a partly-migrated one, and safe to
-- run again later — every statement is idempotent, and no user data is
-- touched or deleted.
--
-- Covers migrations 0001–0007. Regenerate whenever a migration is added;
-- supabase/test/run-local.sh proves this file and migrations/ stay equal.
-- ===========================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users), including pet customisation
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  display_name      text,
  timezone          text not null default 'UTC',
  notify_at         time not null default '21:00',
  expo_push_token   text,
  last_summary_date date,
  created_at        timestamptz not null default now()
);

alter table public.profiles
  add column if not exists pet_species text not null default 'cat',
  add column if not exists pet_color   text not null default '#F6C583',
  add column if not exists pet_name    text not null default 'Bubbles';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_pet_species_check') then
    alter table public.profiles add constraint profiles_pet_species_check
      check (pet_species in ('cat', 'dog', 'bunny', 'frog', 'duck'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_pet_color_check') then
    alter table public.profiles add constraint profiles_pet_color_check
      check (pet_color ~ '^#[0-9A-Fa-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_pet_name_check') then
    alter table public.profiles add constraint profiles_pet_name_check
      check (char_length(btrim(pet_name)) between 1 and 24);
  end if;
end $$;

alter table public.profiles enable row level security;
drop policy if exists "profiles: own row" on public.profiles;
create policy "profiles: own row" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Metric registry — water today; steps/workouts/calories drop in later
-- ---------------------------------------------------------------------------
create table if not exists public.metric_types (
  id          smallint generated always as identity primary key,
  slug        text not null unique,
  unit        text not null,
  aggregation text not null default 'sum'
);

alter table public.metric_types enable row level security;
drop policy if exists "metric_types: readable" on public.metric_types;
create policy "metric_types: readable" on public.metric_types
  for select using (true);

insert into public.metric_types (slug, unit)
values ('water', 'ml')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Bottles (one row per physical sticker) and per-user links
-- ---------------------------------------------------------------------------
create table if not exists public.bottles (
  id         uuid primary key default gen_random_uuid(),
  short_code text not null unique,
  nfc_uid    text unique,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

alter table public.bottles enable row level security;
drop policy if exists "bottles: readable by authenticated" on public.bottles;
create policy "bottles: readable by authenticated" on public.bottles
  for select to authenticated using (true);

create table if not exists public.user_bottles (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  bottle_id   uuid not null references public.bottles (id) on delete cascade,
  nickname    text not null,
  capacity_ml integer not null check (capacity_ml between 50 and 5000),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  primary key (user_id, bottle_id)
);

alter table public.user_bottles enable row level security;
drop policy if exists "user_bottles: own rows" on public.user_bottles;
create policy "user_bottles: own rows" on public.user_bottles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Events and goals
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  metric_type_id  smallint not null references public.metric_types (id),
  value           numeric not null check (value > 0),
  occurred_at     timestamptz not null default now(),
  source          text not null check (source in ('nfc', 'qr', 'manual', 'healthkit', 'health_connect')),
  bottle_id       uuid references public.bottles (id),
  client_event_id uuid not null,
  created_at      timestamptz not null default now(),
  unique (user_id, client_event_id)
);

create index if not exists events_user_day_idx on public.events (user_id, occurred_at desc);

alter table public.events enable row level security;
drop policy if exists "events: own rows" on public.events;
create policy "events: own rows" on public.events
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.goals (
  user_id        uuid not null references public.profiles (id) on delete cascade,
  metric_type_id smallint not null references public.metric_types (id),
  target_value   numeric not null check (target_value > 0),
  effective_from date not null default current_date,
  primary key (user_id, metric_type_id, effective_from)
);

alter table public.goals enable row level security;
drop policy if exists "goals: own rows" on public.goals;
create policy "goals: own rows" on public.goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Web Push subscriptions (one row per opted-in device)
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions: own rows" on public.push_subscriptions;
create policy "push_subscriptions: own rows" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- RPCs, validation triggers and hardening
-- ---------------------------------------------------------------------------

-- Service-role totals for the notification sender.
create or replace function public.admin_today_total(p_user_id uuid)
returns table (total numeric, goal numeric)
language sql security definer set search_path = public as $$
  with me as (select p.id, p.timezone from public.profiles p where p.id = p_user_id),
  metric as (select id from public.metric_types where slug = 'water'),
  local_day as (select (now() at time zone (select timezone from me))::date as d)
  select
    coalesce((select sum(e.value) from public.events e, me, metric, local_day
              where e.user_id = me.id
                and e.metric_type_id = metric.id
                and (e.occurred_at at time zone me.timezone)::date = local_day.d), 0),
    (select g.target_value from public.goals g, metric
      where g.user_id = p_user_id and g.metric_type_id = metric.id
        and g.effective_from <= current_date
      order by g.effective_from desc limit 1);
$$;

revoke execute on function public.admin_today_total(uuid) from public, anon, authenticated;
grant execute on function public.admin_today_total(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 1. Sane volumes and timestamps on every event.
--    CHECK constraints can't call now(), so this is a trigger. It guards the
--    direct table inserts the app makes (manual sips) as well as the RPCs.
-- ---------------------------------------------------------------------------
create or replace function public.validate_event()
returns trigger
language plpgsql as $$
begin
  if new.value < 1 or new.value > 5000 then
    raise exception 'A single log must be between 1 and 5000 ml (got %)', new.value
      using errcode = 'check_violation';
  end if;
  if new.occurred_at > now() + interval '1 day' then
    raise exception 'That time is in the future — check the device clock'
      using errcode = 'check_violation';
  end if;
  if new.occurred_at < now() - interval '365 days' then
    raise exception 'That time is over a year ago — check the device clock'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists events_validate on public.events;
create trigger events_validate
  before insert or update on public.events
  for each row execute function public.validate_event();

-- ---------------------------------------------------------------------------
-- 2. Bottle names: not blank, not a wall of text.
-- ---------------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_bottles_nickname_check') then
    alter table public.user_bottles add constraint user_bottles_nickname_check
      check (char_length(btrim(nickname)) between 1 and 40) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Goals within human range (0.2 L – 20 L).
-- ---------------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'goals_target_range_check') then
    alter table public.goals add constraint goals_target_range_check
      check (target_value between 200 and 20000) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Timezones: reject unknown ones on write, and never let a bad value
--    already in the table break the maths for anyone.
-- ---------------------------------------------------------------------------
create or replace function public.safe_tz(p_tz text)
returns text
language sql stable as $$
  select case
    when p_tz is not null and exists (select 1 from pg_timezone_names where name = p_tz)
    then p_tz else 'UTC'
  end;
$$;

create or replace function public.validate_profile()
returns trigger
language plpgsql as $$
begin
  if new.timezone is null
     or not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown timezone: %', coalesce(new.timezone, '(null)')
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists profiles_validate on public.profiles;
create trigger profiles_validate
  before insert or update of timezone on public.profiles
  for each row execute function public.validate_profile();

-- ---------------------------------------------------------------------------
-- 5. A signed-in user could read EVERY bottle row, i.e. harvest every
--    sticker code in the system. Restrict reads to bottles they've linked;
--    link_bottle() is security definer, so joining a friend's bottle by its
--    code still works.
-- ---------------------------------------------------------------------------
drop policy if exists "bottles: readable by authenticated" on public.bottles;
drop policy if exists "bottles: readable when linked" on public.bottles;
create policy "bottles: readable when linked" on public.bottles
  for select to authenticated using (
    exists (
      select 1 from public.user_bottles ub
      where ub.bottle_id = bottles.id and ub.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Account deletion used to fail with a foreign-key error whenever the
--    person had ever created a bottle. Keep the bottle alive for the friends
--    who linked it; just forget who made it.
-- ---------------------------------------------------------------------------
alter table public.bottles alter column created_by drop not null;

do $$ begin
  if exists (select 1 from pg_constraint where conname = 'bottles_created_by_fkey') then
    alter table public.bottles drop constraint bottles_created_by_fkey;
  end if;
  alter table public.bottles add constraint bottles_created_by_fkey
    foreign key (created_by) references public.profiles (id) on delete set null;

  if exists (select 1 from pg_constraint where conname = 'events_bottle_id_fkey') then
    alter table public.events drop constraint events_bottle_id_fkey;
  end if;
  alter table public.events add constraint events_bottle_id_fkey
    foreign key (bottle_id) references public.bottles (id) on delete set null;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Shared devices: push endpoints are globally unique, so when a second
--    person signs in on the same browser the upsert hit someone else's row
--    and RLS refused it. Hand that case to a security-definer function.
-- ---------------------------------------------------------------------------
create or replace function public.save_push_subscription(
  p_endpoint   text,
  p_p256dh     text,
  p_auth       text,
  p_user_agent text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_user_agent, ''), 200));
end $$;

-- ---------------------------------------------------------------------------
-- 8. Friendlier, stricter RPC input, and a much faster history query.
-- ---------------------------------------------------------------------------
create or replace function public.register_bottle(
  p_nickname    text,
  p_capacity_ml integer,
  p_nfc_uid     text default null
) returns public.bottles
language plpgsql security definer set search_path = public as $$
declare
  v_code   text;
  v_name   text := btrim(coalesce(p_nickname, ''));
  v_bottle public.bottles;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if char_length(v_name) = 0 then raise exception 'Give the bottle a name'; end if;
  if char_length(v_name) > 40 then v_name := left(v_name, 40); end if;
  if p_capacity_ml is null or p_capacity_ml < 50 or p_capacity_ml > 5000 then
    raise exception 'Bottle size must be between 50 and 5000 ml';
  end if;

  loop
    v_code := substr(md5(random()::text || clock_timestamp()::text), 1, 6);
    begin
      insert into public.bottles (short_code, nfc_uid, created_by)
      values (v_code, p_nfc_uid, auth.uid())
      returning * into v_bottle;
      exit;
    exception when unique_violation then
      if p_nfc_uid is not null
         and exists (select 1 from public.bottles where nfc_uid = p_nfc_uid) then
        raise exception 'tag already registered';
      end if;
    end;
  end loop;

  insert into public.user_bottles (user_id, bottle_id, nickname, capacity_ml)
  values (auth.uid(), v_bottle.id, v_name, p_capacity_ml);

  return v_bottle;
end $$;

create or replace function public.link_bottle(
  p_short_code  text,
  p_nickname    text,
  p_capacity_ml integer
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_bottle_id uuid;
  v_name      text := btrim(coalesce(p_nickname, ''));
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if char_length(v_name) = 0 then raise exception 'Give the bottle a name'; end if;
  if char_length(v_name) > 40 then v_name := left(v_name, 40); end if;
  if p_capacity_ml is null or p_capacity_ml < 50 or p_capacity_ml > 5000 then
    raise exception 'Bottle size must be between 50 and 5000 ml';
  end if;

  select id into v_bottle_id from public.bottles where short_code = p_short_code;
  if v_bottle_id is null then raise exception 'unknown bottle'; end if;

  insert into public.user_bottles (user_id, bottle_id, nickname, capacity_ml)
  values (auth.uid(), v_bottle_id, v_name, p_capacity_ml)
  on conflict (user_id, bottle_id)
    do update set nickname = excluded.nickname,
                  capacity_ml = excluded.capacity_ml,
                  is_active = true;
end $$;

create or replace function public.log_bottle_scan(
  p_short_code      text,
  p_client_event_id uuid,
  p_occurred_at     timestamptz default now(),
  p_value_ml        integer default null,
  p_source          text default 'nfc'
) returns public.events
language plpgsql security definer set search_path = public as $$
declare
  v_bottle_id uuid;
  v_capacity  integer;
  v_event     public.events;
  v_metric    smallint;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_value_ml is not null and (p_value_ml < 1 or p_value_ml > 5000) then
    raise exception 'A single log must be between 1 and 5000 ml';
  end if;

  select b.id, ub.capacity_ml into v_bottle_id, v_capacity
  from public.bottles b
  join public.user_bottles ub on ub.bottle_id = b.id and ub.user_id = auth.uid()
  where b.short_code = p_short_code;

  if v_bottle_id is null then raise exception 'bottle not linked'; end if;

  select id into v_metric from public.metric_types where slug = 'water';

  insert into public.events
    (user_id, metric_type_id, value, occurred_at, source, bottle_id, client_event_id)
  values
    (auth.uid(), v_metric, coalesce(p_value_ml, v_capacity), p_occurred_at,
     p_source, v_bottle_id, p_client_event_id)
  on conflict (user_id, client_event_id) do nothing;

  select * into v_event from public.events
  where user_id = auth.uid() and client_event_id = p_client_event_id;
  return v_event;
end $$;

-- today_summary / daily_history: tolerate a bad stored timezone, and bound the
-- scan by occurred_at so the (user_id, occurred_at) index does the work.
create or replace function public.today_summary(p_metric_slug text default 'water')
returns table (total numeric, goal numeric, day date)
language sql security definer set search_path = public as $$
  with me as (
    select p.id, public.safe_tz(p.timezone) as tz from public.profiles p where p.id = auth.uid()
  ),
  metric as (select id from public.metric_types where slug = p_metric_slug),
  local_day as (select (now() at time zone (select tz from me))::date as d)
  select
    coalesce((
      select sum(e.value) from public.events e, me, metric, local_day
      where e.user_id = me.id
        and e.metric_type_id = metric.id
        and e.occurred_at >= (local_day.d::timestamp at time zone me.tz)
        and e.occurred_at <  ((local_day.d + 1)::timestamp at time zone me.tz)
    ), 0),
    (select g.target_value from public.goals g, metric
      where g.user_id = auth.uid() and g.metric_type_id = metric.id
        and g.effective_from <= current_date
      order by g.effective_from desc limit 1),
    (select d from local_day);
$$;

create or replace function public.daily_history(p_days int default 30)
returns table (day date, total numeric, goal numeric)
language sql security definer set search_path = public as $$
  with me as (
    select p.id, public.safe_tz(p.timezone) as tz from public.profiles p where p.id = auth.uid()
  ),
  metric as (select id from public.metric_types where slug = 'water'),
  span as (
    select
      greatest(least(p_days, 366), 1) as n,
      (now() at time zone (select tz from me))::date as today
  ),
  days as (
    select (span.today - offs) as d
    from span, generate_series(0, (select n from span) - 1) as offs
  ),
  -- one pass over the user's recent events, bucketed into local days
  totals as (
    select (e.occurred_at at time zone me.tz)::date as d, sum(e.value) as total
    from public.events e, me, metric, span
    where e.user_id = me.id
      and e.metric_type_id = metric.id
      and e.occurred_at >= ((span.today - span.n + 1)::timestamp at time zone me.tz)
      and e.occurred_at <  ((span.today + 1)::timestamp at time zone me.tz)
    group by 1
  )
  select
    days.d,
    coalesce(t.total, 0),
    (
      select g.target_value from public.goals g, metric
      where g.user_id = auth.uid()
        and g.metric_type_id = metric.id
        and g.effective_from <= days.d
      order by g.effective_from desc limit 1
    )
  from days left join totals t on t.d = days.d
  order by days.d;
$$;

create or replace function public.due_daily_summaries(p_window_minutes int default 15)
returns table (
  user_id    uuid,
  local_date date,
  total      numeric,
  goal       numeric
)
language sql security definer set search_path = public as $$
  with metric as (select id from public.metric_types where slug = 'water'),
  candidates as (
    select
      p.id,
      public.safe_tz(p.timezone) as tz,
      p.notify_at,
      p.last_summary_date,
      (now() at time zone public.safe_tz(p.timezone))::date as local_date,
      extract(hour from (now() at time zone public.safe_tz(p.timezone))) * 60
        + extract(minute from (now() at time zone public.safe_tz(p.timezone))) as local_minutes,
      extract(hour from p.notify_at) * 60
        + extract(minute from p.notify_at) as target_minutes
    from public.profiles p
    where exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  )
  select
    c.id,
    c.local_date,
    coalesce((
      select sum(e.value) from public.events e, metric
      where e.user_id = c.id
        and e.metric_type_id = metric.id
        and e.occurred_at >= (c.local_date::timestamp at time zone c.tz)
        and e.occurred_at <  ((c.local_date + 1)::timestamp at time zone c.tz)
    ), 0),
    (
      select g.target_value from public.goals g, metric
      where g.user_id = c.id and g.metric_type_id = metric.id
        and g.effective_from <= c.local_date
      order by g.effective_from desc limit 1
    )
  from candidates c
  where c.local_minutes >= c.target_minutes
    and c.local_minutes < c.target_minutes + greatest(p_window_minutes, 1)
    and (c.last_summary_date is distinct from c.local_date);
$$;

revoke execute on function public.due_daily_summaries(int) from public, anon, authenticated;
grant execute on function public.due_daily_summaries(int) to service_role;

-- ---------------------------------------------------------------------------
-- Hydration buddies
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists share_progress boolean not null default false;

-- Everyone on the bottles you share, including yourself.
-- Security definer because buddies' rows are invisible under RLS by design;
-- the function is the narrow, audited window through that wall.
create or replace function public.my_buddies()
returns table (
  bottle_id       uuid,
  bottle_nickname text,
  is_me           boolean,
  pet_name        text,
  pet_species     text,
  pet_color       text,
  percent         int,
  goal_met        boolean
)
language sql security definer set search_path = public as $$
  with metric as (select id from public.metric_types where slug = 'water'),
  mine as (
    select ub.bottle_id, ub.nickname
    from public.user_bottles ub
    where ub.user_id = auth.uid() and ub.is_active
  ),
  me as (
    select coalesce((select share_progress from public.profiles where id = auth.uid()), false) as sharing
  ),
  people as (
    select m.bottle_id, m.nickname as bottle_nickname, other.user_id
    from mine m
    join public.user_bottles other
      on other.bottle_id = m.bottle_id and other.is_active
    join public.profiles p on p.id = other.user_id
    cross join me
    -- yourself always; others only when you AND they are sharing
    where other.user_id = auth.uid()
       or (p.share_progress and me.sharing)
  )
  select
    pe.bottle_id,
    pe.bottle_nickname,
    pe.user_id = auth.uid() as is_me,
    p.pet_name,
    p.pet_species,
    p.pet_color,
    case
      when gl.goal is null or gl.goal <= 0 then 0
      else least(999, round(t.total / gl.goal * 100))::int
    end as percent,
    (gl.goal is not null and t.total >= gl.goal) as goal_met
  from people pe
  join public.profiles p on p.id = pe.user_id
  cross join lateral (
    select public.safe_tz(p.timezone) as tz
  ) z
  cross join lateral (
    select coalesce(sum(e.value), 0) as total
    from public.events e, metric
    where e.user_id = pe.user_id
      and e.metric_type_id = metric.id
      and e.occurred_at >= ((now() at time zone z.tz)::date::timestamp at time zone z.tz)
      and e.occurred_at <  (((now() at time zone z.tz)::date + 1)::timestamp at time zone z.tz)
  ) t
  left join lateral (
    select g.target_value as goal
    from public.goals g, metric
    where g.user_id = pe.user_id
      and g.metric_type_id = metric.id
      and g.effective_from <= (now() at time zone z.tz)::date
    order by g.effective_from desc
    limit 1
  ) gl on true
  order by pe.bottle_nickname, goal_met desc, percent desc, p.pet_name;
$$;

select 'Water Tracker database is up to date ✅' as result;
