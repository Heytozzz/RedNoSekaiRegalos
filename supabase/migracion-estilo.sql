-- Ejecutar UNA vez en Supabase > SQL Editor (idempotente).
alter table public.cards add column if not exists pattern_op   smallint not null default 100;
alter table public.cards add column if not exists pattern_mode text not null default 'soft-light';
alter table public.cards drop constraint if exists cards_pattern_style;
alter table public.cards add constraint cards_pattern_style check (pattern_op between 0 and 100 and char_length(pattern_mode) <= 20);
notify pgrst, 'reload schema';
