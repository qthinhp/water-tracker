-- Fix: register_bottle used gen_random_bytes() (pgcrypto). On Supabase,
-- pgcrypto lives in the `extensions` schema, which is not on the function's
-- `search_path = public`, so the call failed with
--   function gen_random_bytes(integer) does not exist
-- Use md5(random()) instead: core Postgres, no extension needed anywhere.

create or replace function public.register_bottle(
  p_nickname    text,
  p_capacity_ml integer,
  p_nfc_uid     text default null
) returns public.bottles
language plpgsql security definer set search_path = public as $$
declare
  v_code   text;
  v_bottle public.bottles;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  loop
    -- 6 hex chars, e.g. '9f3ea2' (~16.7M combos; collision -> retry)
    v_code := substr(md5(random()::text || clock_timestamp()::text), 1, 6);
    begin
      insert into public.bottles (short_code, nfc_uid, created_by)
      values (v_code, p_nfc_uid, auth.uid())
      returning * into v_bottle;
      exit;
    exception when unique_violation then
      -- a duplicate tag must fail loudly instead of looping forever
      if p_nfc_uid is not null
         and exists (select 1 from public.bottles where nfc_uid = p_nfc_uid) then
        raise exception 'tag already registered';
      end if;
    end;
  end loop;

  insert into public.user_bottles (user_id, bottle_id, nickname, capacity_ml)
  values (auth.uid(), v_bottle.id, p_nickname, p_capacity_ml);

  return v_bottle;
end $$;
