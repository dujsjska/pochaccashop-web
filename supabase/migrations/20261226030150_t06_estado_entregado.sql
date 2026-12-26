-- T-06: permitir el estado "entregado" y contarlo en los más vendidos

alter table public.pedidos drop constraint pedidos_estado_check;

alter table public.pedidos add constraint pedidos_estado_check
  check (estado = any (array['pendiente'::text, 'pagado'::text, 'enviado'::text, 'entregado'::text, 'cancelado'::text]));

-- Mismo cuerpo que en producción; solo cambia el filtro de estados de "ventas".
-- create or replace conserva los permisos (anon y authenticated siguen con execute).
create or replace function public.obtener_mas_vendidos()
returns table(producto_id uuid, puesto integer, estrellas numeric, resenas integer)
language sql
stable security definer
set search_path to ''
as $function$
  with ventas as (
    select i.producto_id, sum(i.cantidad) as unidades
    from public.pedido_items i
    join public.pedidos p on p.id = i.pedido_id
    where p.estado in ('pagado', 'enviado', 'entregado') and i.producto_id is not null
    group by i.producto_id
  ),
  existencias as (
    select v.producto_id, sum(v.stock) as stock
    from public.producto_variantes v
    where v.activo and btrim(v.nombre) <> ''
    group by v.producto_id
  ),
  opiniones as (
    select r.producto_id, round(avg(r.estrellas), 1) as estrellas, count(*)::int as resenas
    from public.resenas r
    group by r.producto_id
  )
  select
    pr.id,
    (row_number() over (
      order by
        coalesce(v.unidades, 0) desc,
        (coalesce(e.stock, pr.stock) > 0) desc,
        pr.created_at desc,
        pr.id
    ))::int,
    o.estrellas,
    coalesce(o.resenas, 0)
  from public.productos pr
  left join ventas v on v.producto_id = pr.id
  left join existencias e on e.producto_id = pr.id
  left join opiniones o on o.producto_id = pr.id
  where pr.activo and pr.precio > 0 and btrim(pr.nombre) <> ''
  order by 2;
$function$;
