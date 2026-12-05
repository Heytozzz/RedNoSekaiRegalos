-- Ejecutar UNA vez en Supabase > SQL Editor, ANTES de subir la versión nueva de la web.
-- Es idempotente. No toca tus tarjetas actuales: las que ya existen quedan sin imagen sorpresa
-- (al abrirlas seguirá mostrándose su imagen de siempre).
alter table public.cards add column if not exists reveal_image_path text;
