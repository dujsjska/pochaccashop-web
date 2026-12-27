-- T-32: lista de regalos guardada en la cuenta, con enlace para compartir
--
-- Una fila por cuenta. `items` es el mismo objeto que guarda el navegador: { "producto_id[:variante_id]": piezas }.
-- `token` es NULL mientras no se comparte; ponerlo en NULL otra vez revoca el enlace.
-- No toca pedidos, perfiles ni ninguna política existente.

create table public.listas_regalos (
  user_id    uuid primary key references auth.users (id) on delete cascade, -- se borra al eliminar la cuenta
  items      jsonb not null default '{}'::jsonb
             check (jsonb_typeof(items) = 'object' and octet_length(items::text) <= 20000),
  token      uuid unique,
  updated_at timestamptz not null default now()
);

alter table public.listas_regalos enable row level security;

create policy listas_regalos_propias on public.listas_regalos
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Las tablas nuevas de este proyecto no dan estos permisos por defecto. Los invitados (anon) no reciben ninguno.
revoke all on table public.listas_regalos from anon;
grant select, insert, update, delete on table public.listas_regalos to authenticated;

-- Única puerta para ver una lista ajena: hay que tener el token exacto y solo devuelve productos y piezas,
-- nunca de quién es. SECURITY DEFINER a propósito (salta la RLS solo para esa fila).
create function public.obtener_lista_compartida(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select l.items from public.listas_regalos l where l.token = p_token;
$$;

revoke all on function public.obtener_lista_compartida(uuid) from public;
grant execute on function public.obtener_lista_compartida(uuid) to anon, authenticated;
