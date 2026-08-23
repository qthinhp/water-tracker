-- ===========================================================================
-- Stress / abuse test.
--
-- 01-tests.sql proves the happy paths work. This file attacks the database
-- the way a buggy client, a bored friend, or a bad clock would: absurd
-- values, impossible timestamps, other people's data, malformed settings,
-- and bulk load. Every probe records PASS/FAIL instead of aborting, so one
-- run reports every gap at once.
-- ===========================================================================

create temporary table probe (
  ord    serial,
  area   text,
  name   text,
  result text,
  detail text
);

-- security definer so the probes can still record results after `set role`
create or replace function pg_temp.record(p_area text, p_name text, p_ok boolean, p_detail text default '')
returns void language sql security definer as $$
  insert into probe (area, name, result, detail)
  values (p_area, p_name, case when p_ok then 'PASS' else 'FAIL' end, p_detail);
$$;

-- --------------------------------------------------------------------------
-- Fixtures: two users, one bottle each
-- --------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'attacker@test.dev'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'victim@test.dev');

update public.profiles set timezone = 'Europe/Berlin';

set role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', false);
create temporary table victim_bottle as
  select short_code from public.register_bottle('Victim bottle', 500);

select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', false);
create temporary table my_bottle as
  select short_code from public.register_bottle('My bottle', 500);

insert into public.goals (user_id, metric_type_id, target_value)
select 'aaaaaaaa-0000-0000-0000-00000000000a', id, 2500 from public.metric_types where slug = 'water';

-- --------------------------------------------------------------------------
-- 1. Absurd volumes
-- --------------------------------------------------------------------------
do $$
declare ok boolean;
begin
  begin
    insert into public.events (user_id, metric_type_id, value, source, client_event_id)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 1, 10000000, 'manual', gen_random_uuid());
    ok := false;   -- accepted 10,000 litres in one sip
  exception when others then ok := true;
  end;
  perform pg_temp.record('volume', 'reject a 10,000,000 ml manual sip', ok,
    case when ok then '' else 'a client bug or prank can log 10,000 L' end);
end $$;

do $$
declare ok boolean;
begin
  begin
    perform public.log_bottle_scan((select short_code from my_bottle),
      gen_random_uuid(), now(), 9999999, 'nfc');
    ok := false;
  exception when others then ok := true;
  end;
  perform pg_temp.record('volume', 'reject a 9,999,999 ml scan override', ok,
    case when ok then '' else 'log_bottle_scan trusts p_value_ml with no ceiling' end);
end $$;

do $$
declare ok boolean;
begin
  begin
    insert into public.events (user_id, metric_type_id, value, source, client_event_id)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 1, -500, 'manual', gen_random_uuid());
    ok := false;
  exception when others then ok := true;
  end;
  perform pg_temp.record('volume', 'reject a negative sip', ok);
end $$;

-- --------------------------------------------------------------------------
-- 2. Impossible timestamps
-- --------------------------------------------------------------------------
do $$
declare ok boolean;
begin
  begin
    insert into public.events (user_id, metric_type_id, value, occurred_at, source, client_event_id)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 1, 500, now() + interval '5 years',
            'manual', gen_random_uuid());
    ok := false;
  exception when others then ok := true;
  end;
  perform pg_temp.record('time', 'reject a sip logged 5 years in the future', ok,
    case when ok then '' else 'future events poison today totals and streaks forever' end);
end $$;

do $$
declare ok boolean;
begin
  begin
    perform public.log_bottle_scan((select short_code from my_bottle),
      gen_random_uuid(), now() - interval '10 years', null, 'nfc');
    ok := false;
  exception when others then ok := true;
  end;
  perform pg_temp.record('time', 'reject a scan dated 10 years ago', ok,
    case when ok then '' else 'a wrong device clock silently rewrites history' end);
end $$;

-- --------------------------------------------------------------------------
-- 3. Junk text
-- --------------------------------------------------------------------------
do $$
declare ok boolean;
begin
  begin
    perform public.register_bottle('', 500);
    ok := false;
  exception when others then ok := true;
  end;
  perform pg_temp.record('text', 'reject an empty bottle name', ok,
    case when ok then '' else 'nameless bottles render as blank rows' end);
end $$;

do $$
declare longest int;
begin
  begin
    perform public.register_bottle(repeat('x', 5000), 500);
  exception when others then null;   -- rejecting outright is fine too
  end;
  select coalesce(max(char_length(nickname)), 0) into longest from public.user_bottles;
  perform pg_temp.record('text', 'a 5,000-character bottle name cannot be stored', longest <= 40,
    format('longest stored nickname is %s characters', longest));
end $$;

-- --------------------------------------------------------------------------
-- 4. Other people's data
-- --------------------------------------------------------------------------
do $$
declare leaked int; mine int;
begin
  select count(*) into leaked from public.bottles
   where short_code = (select short_code from victim_bottle);
  select count(*) into mine from public.bottles
   where short_code in (select short_code from my_bottle);
  perform pg_temp.record('privacy', 'cannot read a bottle I have not linked', leaked = 0,
    case when leaked = 0 then '' else 'another user''s sticker code is readable' end);
  perform pg_temp.record('privacy', 'can still read my own linked bottles', mine = 1,
    format('%s of my own bottles visible (the app joins on this)', mine));
end $$;

do $$
declare n int;
begin
  select count(*) into n from public.events
   where user_id = 'bbbbbbbb-0000-0000-0000-00000000000b';
  perform pg_temp.record('privacy', 'cannot read another user''s events', n = 0);
end $$;

do $$
declare ok boolean; n int;
begin
  update public.profiles set pet_name = 'Hacked'
   where id = 'bbbbbbbb-0000-0000-0000-00000000000b';
  select count(*) into n from public.profiles
   where id = 'bbbbbbbb-0000-0000-0000-00000000000b' and pet_name = 'Hacked';
  perform pg_temp.record('privacy', 'cannot rename another user''s pet', n = 0);
end $$;

-- --------------------------------------------------------------------------
-- 5. Settings that break the maths
-- --------------------------------------------------------------------------
do $$
declare ok boolean;
begin
  begin
    update public.profiles set timezone = 'Mars/Olympus_Mons'
     where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
    ok := false;
  exception when others then ok := true;
  end;
  perform pg_temp.record('settings', 'reject an invalid timezone', ok,
    case when ok then '' else 'one bad timezone breaks that user''s totals' end);
end $$;

-- If the bad timezone stuck, does it take the whole notification run down?
do $$
declare ok boolean := true; msg text := '';
begin
  begin
    perform 1 from public.today_summary();
  exception when others then
    ok := false; msg := sqlerrm;
  end;
  perform pg_temp.record('settings', 'today_summary survives a bad timezone', ok, msg);
end $$;

reset role;
do $$
declare ok boolean := true; msg text := '';
begin
  begin
    perform 1 from public.due_daily_summaries(15);
  exception when others then
    ok := false; msg := sqlerrm;
  end;
  perform pg_temp.record('settings', 'nightly job survives ONE bad timezone', ok,
    case when ok then '' else 'every user loses their notification: ' || msg end);
end $$;

-- put it back so later probes are meaningful
update public.profiles set timezone = 'Europe/Berlin'
 where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', false);
do $$
declare ok boolean;
begin
  begin
    insert into public.goals (user_id, metric_type_id, target_value, effective_from)
    values ('aaaaaaaa-0000-0000-0000-00000000000a', 1, 100000000, current_date + 1);
    ok := false;
  exception when others then ok := true;
  end;
  perform pg_temp.record('settings', 'reject a 100,000 litre daily goal', ok,
    case when ok then '' else 'absurd goals make the bottle art and % meaningless' end);
end $$;

-- --------------------------------------------------------------------------
-- 6. Account deletion (a friend asks to be removed)
-- --------------------------------------------------------------------------
reset role;
do $$
declare ok boolean := true; msg text := '';
begin
  begin
    delete from auth.users where id = 'bbbbbbbb-0000-0000-0000-00000000000b';
  exception when others then
    ok := false; msg := sqlerrm;
  end;
  perform pg_temp.record('lifecycle', 'a user with bottles can be deleted', ok,
    case when ok then '' else 'account deletion fails: ' || msg end);
end $$;

-- --------------------------------------------------------------------------
-- 7. Bulk load: a year of heavy logging, then the queries the app runs
-- --------------------------------------------------------------------------
insert into public.events (user_id, metric_type_id, value, occurred_at, source, client_event_id)
select 'aaaaaaaa-0000-0000-0000-00000000000a', 1, 250,
       now() - (n || ' minutes')::interval, 'manual', gen_random_uuid()
from generate_series(1, 20000) as n;

analyze public.events;

set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', false);

do $$
declare t0 timestamptz; ms numeric; plan text;
begin
  t0 := clock_timestamp();
  perform 1 from public.today_summary();
  ms := extract(milliseconds from clock_timestamp() - t0);
  perform pg_temp.record('scale', 'today_summary under 20k events', ms < 200,
    round(ms, 1)::text || ' ms');

  t0 := clock_timestamp();
  perform 1 from public.daily_history(30);
  ms := extract(milliseconds from clock_timestamp() - t0);
  perform pg_temp.record('scale', 'daily_history(30) under 20k events', ms < 800,
    round(ms, 1)::text || ' ms');
end $$;

-- Does the app's own "recent sips" query use the index, or scan everything?
do $$
declare plan json; uses_index boolean;
begin
  execute 'explain (format json) select id, value, occurred_at from public.events '
       || 'where occurred_at >= now() - interval ''36 hours'' order by occurred_at desc limit 30'
    into plan;
  uses_index := plan::text ilike '%Index%';
  perform pg_temp.record('scale', 'recent-sips query uses an index', uses_index,
    case when uses_index then '' else 'sequential scan over every event row' end);
end $$;

reset role;

-- --------------------------------------------------------------------------
-- Report
-- --------------------------------------------------------------------------
select
  area,
  name,
  result,
  detail
from probe
order by ord;

select
  count(*) filter (where result = 'PASS') as passed,
  count(*) filter (where result = 'FAIL') as failed
from probe;

do $$
declare n int;
begin
  select count(*) into n from probe where result = 'FAIL';
  if n > 0 then
    raise exception '% stress probe(s) failed — see the table above', n;
  end if;
end $$;
