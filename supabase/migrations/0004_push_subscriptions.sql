-- Web Push subscriptions. One row per browser/device that opted in.
-- (The mobile prototype used Expo push tokens on profiles; the website uses
-- the W3C Push API instead, where each device hands us an endpoint + keys.)

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,          -- client public key (payload encryption)
  auth       text not null,          -- client auth secret
  user_agent text,
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: own rows" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- The sender runs with the service role, which bypasses RLS.

-- Everyone due a daily summary right now, with their totals already computed.
-- `p_window_minutes` matches the cron interval: a user is due when their local
-- clock has just passed their notify_at and they haven't been summarised today.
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
      p.timezone,
      p.notify_at,
      (now() at time zone p.timezone)::date as local_date,
      extract(hour from (now() at time zone p.timezone)) * 60
        + extract(minute from (now() at time zone p.timezone)) as local_minutes,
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
        and (e.occurred_at at time zone c.timezone)::date = c.local_date
    ), 0),
    (
      select g.target_value from public.goals g, metric
      where g.user_id = c.id and g.metric_type_id = metric.id
        and g.effective_from <= c.local_date
      order by g.effective_from desc limit 1
    )
  from candidates c
  join public.profiles p on p.id = c.id
  where c.local_minutes >= c.target_minutes
    and c.local_minutes < c.target_minutes + greatest(p_window_minutes, 1)
    and (p.last_summary_date is distinct from c.local_date);
$$;

revoke execute on function public.due_daily_summaries(int) from public, anon, authenticated;
grant execute on function public.due_daily_summaries(int) to service_role;
