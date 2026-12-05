-- Ejecutar UNA vez en Supabase > SQL Editor, ANTES de subir la versión nueva de la web.
-- Es idempotente. Las tarjetas actuales quedan sin estampado (pattern_path = null).
alter table public.cards add column if not exists pattern_path text;
alter table public.cards add column if not exists pattern_gap  smallint not null default 35;
alter table public.cards add column if not exists pattern_size smallint not null default 28;
alter table public.cards add column if not exists pattern_rot  smallint not null default 0;
alter table public.cards drop constraint if exists cards_pattern_ranges;
alter table public.cards add constraint cards_pattern_ranges check (
  pattern_gap between 0 and 100 and pattern_size between 10 and 60 and pattern_rot between -180 and 180
);
