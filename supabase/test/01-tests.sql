-- Backend test suite. Run after 00-shim.sql + migrations/0001_init.sql.
-- Exercises the whole story: signup trigger, bottle registration, the
-- idempotent scan RPC, per-user sharing, RLS isolation, and the
-- timezone-correct daily totals. Any failure aborts with an exception.

\set ON_ERROR_STOP on

-- Fixed identities for the whole run
\set alice '11111111-1111-1111-1111-111111111111'
\set bob   '22222222-2222-2222-2222-222222222222'
\set carol '33333333-3333-3333-3333-333333333333'

-- ---------------------------------------------------------------------------
-- 1. Signup trigger creates profiles
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  (:'alice', 'alice@test.dev'),
  (:'bob',   'bob@test.dev'),
  (:'carol', 'carol@test.dev');

do $$ begin
  assert (select count(*) from public.profiles) = 3,
    'signup trigger should have created 3 profiles';
end $$;

update public.profiles set timezone = 'Asia/Ho_Chi_Minh' where id = '11111111-1111-1111-1111-111111111111';
update public.profiles set timezone = 'Pacific/Kiritimati' where id = '33333333-3333-3333-3333-333333333333';

insert into public.goals (user_id, metric_type_id, target_value)
select '11111111-1111-1111-1111-111111111111', id, 2500 from public.metric_types where slug = 'water';

-- ---------------------------------------------------------------------------
-- 2. Alice registers a bottle (as an authenticated client)
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

create temporary table t (code text);
insert into t select short_code from public.register_bottle('Big Blue', 500);

do $$ begin
  assert (select count(*) from public.user_bottles) = 1, 'alice should have 1 linked bottle';
  assert (select capacity_ml from public.user_bottles limit 1) = 500, 'capacity should be 500';
  assert length((select code from t)) = 6, 'short_code should be 6 chars';
end $$;

-- ---------------------------------------------------------------------------
-- 3. Scan logging: default capacity, override, and idempotency
-- ---------------------------------------------------------------------------
select public.log_bottle_scan((select code from t), 'aaaaaaaa-0000-0000-0000-000000000001'::uuid);
-- same client_event_id again (offline retry / double tap) -> must NOT duplicate
select public.log_bottle_scan((select code from t), 'aaaaaaaa-0000-0000-0000-000000000001'::uuid);
-- second scan with a value override (the ¾ adjuster path re-logs at 375)
select public.log_bottle_scan((select code from t), 'aaaaaaaa-0000-0000-0000-000000000002'::uuid, now(), 375);

do $$ begin
  assert (select count(*) from public.events) = 2, 'retry must not create a duplicate event';
  assert (select sum(value) from public.events) = 875, 'total should be 500 + 375';
end $$;

do $$
declare r record;
begin
  select * into r from public.today_summary();
  assert r.total = 875, format('alice today total: expected 875, got %s', r.total);
  assert r.goal = 2500, format('alice goal: expected 2500, got %s', r.goal);
end $$;

-- ---------------------------------------------------------------------------
-- 4. Sharing: Bob scans Alice's sticker
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

-- unlinked scan must fail loudly (the app catches this and opens LinkBottle)
do $$
declare code text;
begin
  select t.code into code from t;
  begin
    perform public.log_bottle_scan(code, 'bbbbbbbb-0000-0000-0000-000000000001'::uuid);
    raise exception 'scan of an unlinked bottle should have failed';
  exception when others then
    if sqlerrm not like '%bottle not linked%' then raise; end if;
  end;
end $$;

-- link with HIS OWN fill amount, then scan
select public.link_bottle((select code from t), 'Blue (Bob)', 750);
select public.log_bottle_scan((select code from t), 'bbbbbbbb-0000-0000-0000-000000000002'::uuid);

do $$
declare r record;
begin
  select * into r from public.today_summary();
  assert r.total = 750, format('bob today total: expected 750 (his capacity), got %s', r.total);
end $$;

-- ---------------------------------------------------------------------------
-- 5. RLS isolation: Bob only sees Bob
-- ---------------------------------------------------------------------------
do $$ begin
  assert (select count(*) from public.events) = 1, 'bob must only see his own event';
end $$;

-- bob attempts to modify alice's event by its client_event_id -> 0 rows
update public.events set value = 9999 where client_event_id = 'aaaaaaaa-0000-0000-0000-000000000001';

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select count(*) from public.events) = 2, 'alice sees her 2 events';
  assert (select sum(value) from public.events) = 875, 'alice''s data untouched by bob''s update';
end $$;

-- admin helper must not be callable by clients
do $$
begin
  begin
    perform public.admin_today_total('11111111-1111-1111-1111-111111111111');
    raise exception 'admin_today_total should be denied to authenticated role';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Timezone correctness (the classic hydration-app bug)
--    Carol is UTC+14. An event at her local 00:30 TODAY may be "yesterday"
--    in UTC — it must still count. Her local 23:00 YESTERDAY must not.
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', false);

insert into public.events (user_id, metric_type_id, value, occurred_at, source, client_event_id)
select '33333333-3333-3333-3333-333333333333', id, 111,
       ((now() at time zone 'Pacific/Kiritimati')::date::timestamp + interval '30 minutes') at time zone 'Pacific/Kiritimati',
       'manual', 'cccccccc-0000-0000-0000-000000000001'
from public.metric_types where slug = 'water';

insert into public.events (user_id, metric_type_id, value, occurred_at, source, client_event_id)
select '33333333-3333-3333-3333-333333333333', id, 999,
       (((now() at time zone 'Pacific/Kiritimati')::date::timestamp - interval '1 hour') at time zone 'Pacific/Kiritimati'),
       'manual', 'cccccccc-0000-0000-0000-000000000002'
from public.metric_types where slug = 'water';

set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
do $$
declare r record;
begin
  select * into r from public.today_summary();
  assert r.total = 111,
    format('carol: expected 111 (today-local only, yesterday-local excluded), got %s', r.total);
end $$;

-- ---------------------------------------------------------------------------
-- 7. Service-role path used by the daily-summary edge function
-- ---------------------------------------------------------------------------
reset role;
do $$
declare r record;
begin
  select * into r from public.admin_today_total('11111111-1111-1111-1111-111111111111');
  assert r.total = 875, format('admin total for alice: expected 875, got %s', r.total);
  assert r.goal = 2500, 'admin goal for alice: expected 2500';
end $$;

-- ---------------------------------------------------------------------------
-- 8. Duplicate NFC tag registration is rejected
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select public.register_bottle('Gym bottle', 750, '04:AA:BB:CC:DD:EE:FF');
do $$
begin
  begin
    perform public.register_bottle('Sneaky clone', 500, '04:AA:BB:CC:DD:EE:FF');
    raise exception 'duplicate nfc_uid should have been rejected';
  exception when others then
    if sqlerrm not like '%already registered%' then raise; end if;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 9. daily_history: zero-filled days, per-day goals, timezone-local buckets
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', false);

-- give alice one event YESTERDAY (her tz) so history has a second bucket
insert into public.events (user_id, metric_type_id, value, occurred_at, source, client_event_id)
select '11111111-1111-1111-1111-111111111111', id, 2600,
       (((now() at time zone 'Asia/Ho_Chi_Minh')::date::timestamp - interval '10 hours') at time zone 'Asia/Ho_Chi_Minh'),
       'manual', 'aaaaaaaa-0000-0000-0000-000000000003'
from public.metric_types where slug = 'water';

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
declare rows_count int; today_total numeric; yday_total numeric; oldest_total numeric; g numeric;
begin
  select count(*) into rows_count from public.daily_history(7);
  assert rows_count = 7, format('daily_history(7) should return 7 rows, got %s', rows_count);

  select h.total, h.goal into today_total, g from public.daily_history(7) h
    order by h.day desc limit 1;
  assert today_total = 875, format('history today: expected 875, got %s', today_total);
  assert g = 2500, 'history today goal: expected 2500';

  select h.total into yday_total from public.daily_history(7) h
    order by h.day desc offset 1 limit 1;
  assert yday_total = 2600, format('history yesterday: expected 2600, got %s', yday_total);

  select h.total into oldest_total from public.daily_history(7) h
    order by h.day asc limit 1;
  assert oldest_total = 0, 'history must zero-fill days with no events';
end $$;

-- ---------------------------------------------------------------------------
-- 10. due_daily_summaries: only subscribed users, only inside their local
--     window, only once per local day, and locked away from clients.
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', false);

-- Alice opts in to push; her notify time is "one minute ago" in her timezone.
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values ('11111111-1111-1111-1111-111111111111', 'https://push.example/alice', 'k', 'a');

update public.profiles
set notify_at = ((now() at time zone 'Asia/Ho_Chi_Minh') - interval '1 minute')::time,
    last_summary_date = null
where id = '11111111-1111-1111-1111-111111111111';

-- Bob is inside his window too, but never subscribed -> must NOT appear.
update public.profiles
set notify_at = (now() at time zone timezone)::time,
    last_summary_date = null
where id = '22222222-2222-2222-2222-222222222222';

do $$
declare n int; r record;
begin
  select count(*) into n from public.due_daily_summaries(15);
  assert n = 1, format('expected exactly 1 due user (alice), got %s', n);

  select * into r from public.due_daily_summaries(15) limit 1;
  assert r.user_id = '11111111-1111-1111-1111-111111111111', 'due user should be alice';
  assert r.total = 875, format('due total for alice: expected 875, got %s', r.total);
  assert r.goal = 2500, 'due goal for alice: expected 2500';
end $$;

-- Once marked sent for her local day she drops out (no double sends).
update public.profiles
set last_summary_date = (now() at time zone 'Asia/Ho_Chi_Minh')::date
where id = '11111111-1111-1111-1111-111111111111';

do $$
declare n int;
begin
  select count(*) into n from public.due_daily_summaries(15);
  assert n = 0, format('already-summarised user must not repeat, got %s', n);
end $$;

-- Clients must not be able to enumerate other people's due notifications.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
begin
  begin
    perform public.due_daily_summaries(15);
    raise exception 'due_daily_summaries should be denied to authenticated role';
  exception when insufficient_privilege then null;
  end;
end $$;

-- And a user only ever sees their own push subscriptions.
do $$ begin
  assert (select count(*) from public.push_subscriptions) = 1, 'alice sees her own subscription';
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  assert (select count(*) from public.push_subscriptions) = 0, 'bob must not see alice''s subscription';
end $$;

-- ---------------------------------------------------------------------------
-- 11. Buddies: opt-in, reciprocal, scoped to shared bottles, never leaky.
--     Alice and Bob already share one bottle from section 4. One row is
--     returned per person PER BOTTLE, so assertions scope to 'Big Blue'.
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', false);

-- Carol is a stranger with her own bottle and sharing ON: never visible.
insert into public.user_bottles (user_id, bottle_id, nickname, capacity_ml)
select '33333333-3333-3333-3333-333333333333', b.id, 'Carol only', 500
from public.bottles b where b.short_code <> (select code from t) limit 1;
update public.profiles set share_progress = true
 where id = '33333333-3333-3333-3333-333333333333';

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- (a) nobody sharing -> I still see myself, and only myself
do $$
declare n int; mine int;
begin
  select count(*) into n from public.my_buddies() where bottle_nickname = 'Big Blue';
  select count(*) into mine from public.my_buddies()
   where bottle_nickname = 'Big Blue' and is_me;
  assert mine = 1, format('should always see myself, got %s', mine);
  assert n = 1, format('nobody sharing yet, expected 1 row, got %s', n);
end $$;

-- (b) Bob shares but I do not -> reciprocity means I still cannot see him
reset role;
update public.profiles set share_progress = true
 where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
declare n int;
begin
  select count(*) into n from public.my_buddies() where bottle_nickname = 'Big Blue';
  assert n = 1, format('no lurking: not sharing means not seeing, got %s rows', n);
end $$;

-- (c) I share too -> we can both see each other
reset role;
update public.profiles set share_progress = true
 where id = '11111111-1111-1111-1111-111111111111';
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
declare r record; n int;
begin
  select count(*) into n from public.my_buddies() where bottle_nickname = 'Big Blue';
  assert n = 2, format('expected me + bob, got %s', n);

  select * into r from public.my_buddies()
   where bottle_nickname = 'Big Blue' and is_me;
  assert r.percent = 35, format('875 of 2500 should read 35%%, got %s', r.percent);
  assert r.goal_met = false, 'goal is not met at 35%%';
  assert r.pet_name is not null, 'buddy rows carry a pet name';

  select * into r from public.my_buddies()
   where bottle_nickname = 'Big Blue' and not is_me;
  assert r.percent = 0, format('bob has no goal, so percent 0, got %s', r.percent);

  assert not exists (
    select 1 from public.my_buddies() where bottle_nickname = 'Carol only'
  ), 'a bottle I do not share must never appear';
end $$;

-- (d) Bob sees the same pairing from his side
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$
declare n int;
begin
  select count(*) into n from public.my_buddies() where bottle_nickname = 'Blue (Bob)';
  assert n = 2, format('bob should see himself + alice, got %s', n);
end $$;

-- (e) opting out removes you from other people's lists immediately
reset role;
update public.profiles set share_progress = false
 where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
declare n int;
begin
  select count(*) into n from public.my_buddies() where bottle_nickname = 'Big Blue';
  assert n = 1, format('after opting out bob must vanish, got %s rows', n);
end $$;

reset role;
select 'ALL BACKEND TESTS PASSED ✅' as result;
