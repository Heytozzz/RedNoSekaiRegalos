-- Ejecutar UNA vez en Supabase > SQL Editor, ANTES de subir la versión nueva de la web.
-- Es idempotente: se puede volver a ejecutar sin errores. No toca tus tarjetas actuales
-- (todas quedan con wrapped = false, es decir, sin envoltura).
alter table public.cards add column if not exists wrapped boolean not null default false;
alter table public.cards add column if not exists wrap_color text;
alter table public.cards drop constraint if exists cards_wrap_color_len;
alter table public.cards add constraint cards_wrap_color_len check (wrap_color is null or char_length(wrap_color) <= 20);
