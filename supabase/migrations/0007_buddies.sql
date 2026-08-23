-- ===========================================================================
-- Hydration buddies: people who share a bottle can cheer each other on.
--
-- Privacy stance: sharing is OFF by default, and even when it is on, a buddy
-- only ever sees your pet (name, species, colour) and your percentage of goal
-- for today. Never your email, your bottle list, your history, or how many
-- millilitres you actually drank.
--
-- Reciprocal by design: you only see buddies while you are sharing too, so
-- nobody can lurk on other people's progress while hiding their own.
-- ===========================================================================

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
