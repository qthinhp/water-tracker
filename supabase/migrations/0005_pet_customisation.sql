-- Let everyone pick who lives in their bottle.
-- Defaults keep existing users exactly as they are: an orange-tan cat
-- called Bubbles.

alter table public.profiles
  add column if not exists pet_species text    not null default 'cat',
  add column if not exists pet_color   text    not null default '#F6C583',
  add column if not exists pet_name    text    not null default 'Bubbles';

alter table public.profiles
  add constraint profiles_pet_species_check
    check (pet_species in ('cat', 'dog', 'bunny', 'frog', 'duck')),
  add constraint profiles_pet_color_check
    check (pet_color ~ '^#[0-9A-Fa-f]{6}$'),
  add constraint profiles_pet_name_check
    check (char_length(btrim(pet_name)) between 1 and 24);
