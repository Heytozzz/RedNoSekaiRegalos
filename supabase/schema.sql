-- Ejecutar en Supabase > SQL Editor. Se puede volver a ejecutar sin errores (es idempotente).
-- Un solo tablero: todos pueden VER; solo los EDITORES (tabla public.editors) pueden escribir.

-- 0) Limpieza de políticas de ejecuciones anteriores ---------------------------
drop policy if exists "cards_select_public"  on public.cards;
drop policy if exists "cards_insert_owner"   on public.cards;
drop policy if exists "cards_update_owner"   on public.cards;
drop policy if exists "cards_delete_owner"   on public.cards;
drop policy if exists "cards_insert_editors" on public.cards;
drop policy if exists "cards_update_editors" on public.cards;
drop policy if exists "cards_delete_editors" on public.cards;

drop policy if exists "img_insert_owner"   on storage.objects;
drop policy if exists "img_update_owner"   on storage.objects;
drop policy if exists "img_delete_owner"   on storage.objects;
drop policy if exists "img_select_editors" on storage.objects;
drop policy if exists "img_insert_editors" on storage.objects;
drop policy if exists "img_update_editors" on storage.objects;
drop policy if exists "img_delete_editors" on storage.objects;

-- 1) Editores ---------------------------------------------------------------
create table if not exists public.editors (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.editors enable row level security;
-- Sin políticas: nadie la toca desde el navegador. Se administra desde el SQL Editor.

create or replace function public.is_editor()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.editors where user_id = auth.uid());
$$;
grant execute on function public.is_editor() to anon, authenticated;

-- 2) Tarjetas ---------------------------------------------------------------
create table if not exists public.cards (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) <= 120),
  description text check (char_length(description) <= 2000),
  recipient   text not null check (char_length(recipient) <= 80),
  image_path  text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- Por si la tabla ya existía de una ejecución anterior sin esta columna:
alter table public.cards add column if not exists created_by uuid default auth.uid();
-- Envoltura de regalo (la tarjeta se muestra cerrada hasta que alguien la desenvuelve):
alter table public.cards add column if not exists wrapped boolean not null default false;
alter table public.cards add column if not exists wrap_color text;
alter table public.cards drop constraint if exists cards_wrap_color_len;
alter table public.cards add constraint cards_wrap_color_len check (wrap_color is null or char_length(wrap_color) <= 20);
-- Imagen sorpresa: la que se muestra al abrir el regalo (si es null se usa image_path):
alter table public.cards add column if not exists reveal_image_path text;
-- Estampado del papel de regalo (imagen + separación %, tamaño % y rotación en grados):
alter table public.cards add column if not exists pattern_path text;
alter table public.cards add column if not exists pattern_gap  smallint not null default 35;
alter table public.cards add column if not exists pattern_size smallint not null default 28;
alter table public.cards add column if not exists pattern_rot  smallint not null default 0;
alter table public.cards drop constraint if exists cards_pattern_ranges;
alter table public.cards add constraint cards_pattern_ranges check (
  pattern_gap between 0 and 100 and pattern_size between 10 and 60 and pattern_rot between -180 and 180
);
alter table public.cards add column if not exists pattern_op   smallint not null default 100;
alter table public.cards add column if not exists pattern_mode text not null default 'soft-light';
alter table public.cards drop constraint if exists cards_pattern_style;
alter table public.cards add constraint cards_pattern_style check (pattern_op between 0 and 100 and char_length(pattern_mode) <= 20);
alter table public.cards enable row level security;

create policy "cards_select_public" on public.cards
  for select to anon, authenticated using (true);
create policy "cards_insert_editors" on public.cards
  for insert to authenticated with check (public.is_editor());
create policy "cards_update_editors" on public.cards
  for update to authenticated using (public.is_editor()) with check (public.is_editor());
create policy "cards_delete_editors" on public.cards
  for delete to authenticated using (public.is_editor());

-- Permisos de acceso a la tabla (aparte de las políticas RLS). Sin esto sale "permission denied".
grant usage on schema public to anon, authenticated;
grant select on public.cards to anon, authenticated;
grant insert, update, delete on public.cards to authenticated;

-- 3) Imágenes ---------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('gift-images', 'gift-images', true)
on conflict (id) do nothing;

-- Necesaria para borrar: un DELETE con WHERE también exige poder "ver" la fila.
-- Solo editores (los visitantes ven las imágenes por su URL pública, sin esta política).
create policy "img_select_editors" on storage.objects
  for select to authenticated
  using (bucket_id = 'gift-images' and public.is_editor());

create policy "img_insert_editors" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gift-images' and public.is_editor());
create policy "img_update_editors" on storage.objects
  for update to authenticated
  using (bucket_id = 'gift-images' and public.is_editor());
create policy "img_delete_editors" on storage.objects
  for delete to authenticated
  using (bucket_id = 'gift-images' and public.is_editor());

-- 4) Añadir editores (el usuario debe existir en Authentication > Users)
-- Cambia el correo y ejecuta esta línea por cada persona a la que quieras dar acceso:
-- insert into public.editors (user_id) select id from auth.users where email = 'tu@correo.com' on conflict do nothing;
-- Para quitar acceso:
-- delete from public.editors where user_id = (select id from auth.users where email = 'tu@correo.com');
