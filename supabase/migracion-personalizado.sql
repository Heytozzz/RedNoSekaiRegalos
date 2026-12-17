-- Ejecutar UNA vez en Supabase > SQL Editor (idempotente).
-- Envoltura personalizada (colores elegidos) y presets guardados.
alter table public.cards add column if not exists wrap_paper  text;
alter table public.cards add column if not exists wrap_ribbon text;
alter table public.cards drop constraint if exists cards_wrap_hex;
alter table public.cards add constraint cards_wrap_hex check (
  (wrap_paper  is null or wrap_paper  ~ '^#[0-9a-fA-F]{6}$') and
  (wrap_ribbon is null or wrap_ribbon ~ '^#[0-9a-fA-F]{6}$')
);

create table if not exists public.wrap_presets (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 1 and 40),
  paper        text not null check (paper  ~ '^#[0-9a-fA-F]{6}$'),
  ribbon       text not null check (ribbon ~ '^#[0-9a-fA-F]{6}$'),
  pattern_path text,
  pattern_gap  smallint not null default 35 check (pattern_gap  between 0 and 100),
  pattern_size smallint not null default 28 check (pattern_size between 10 and 60),
  pattern_rot  smallint not null default 0  check (pattern_rot  between -180 and 180),
  pattern_op   smallint not null default 100 check (pattern_op  between 0 and 100),
  pattern_mode text not null default 'soft-light' check (char_length(pattern_mode) <= 20),
  created_at   timestamptz not null default now()
);
alter table public.wrap_presets enable row level security;
drop policy if exists "presets_editors" on public.wrap_presets;
create policy "presets_editors" on public.wrap_presets
  for all to authenticated using (public.is_editor()) with check (public.is_editor());
grant select, insert, update, delete on public.wrap_presets to authenticated;
notify pgrst, 'reload schema';
