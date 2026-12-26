-- T-15: transiciones de estado válidas y reposición atómica de stock al cancelar
--
-- pendiente -> pagado | cancelado
-- pagado    -> enviado | cancelado
-- enviado   -> entregado | cancelado
-- entregado y cancelado son finales.

-- Piezas que DE VERDAD salieron del inventario: el descuento se recorta en 0, así que puede ser menos
-- que lo pedido. null = pedido descontado antes de esta migración (se repone lo pedido).
alter table public.pedidos add column stock_descontado_detalle jsonb;

-- Mismo cuerpo que en producción; solo agrega el registro de lo descontado.
-- create or replace conserva los permisos (solo service_role).
create or replace function public.descontar_stock_pedido(p_pedido text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id public.pedidos.id%type;
  v_hecho boolean;
  v_antes integer;
  r record;
  ajustes jsonb := '[]'::jsonb;
  v_detalle jsonb := '[]'::jsonb;
begin
  select id, stock_descontado into v_id, v_hecho from pedidos
    where id::text = p_pedido and estado in ('pagado','enviado','entregado') for update;
  if not found or v_hecho then return ajustes; end if;

  for r in
    select producto_id, variante_id, coalesce(variante_nombre,'') <> '' as con_variante, sum(cantidad)::int as c
    from pedido_items where pedido_id = v_id
    group by 1,2,3 order by 1,2
  loop
    v_antes := null;
    if r.variante_id is not null then
      select stock into v_antes from producto_variantes where id = r.variante_id for update;
      update producto_variantes set stock = greatest(v_antes - r.c, 0) where id = r.variante_id;
    elsif not r.con_variante then
      select stock into v_antes from productos where id = r.producto_id for update;
      update productos set stock = greatest(v_antes - r.c, 0) where id = r.producto_id;
    end if;
    if v_antes is not null then
      ajustes := ajustes || jsonb_build_object('producto_id', r.producto_id, 'variante_id', r.variante_id,
        'antes', v_antes, 'cantidad', r.c, 'despues', greatest(v_antes - r.c, 0));
      v_detalle := v_detalle || jsonb_build_object('producto_id', r.producto_id, 'variante_id', r.variante_id,
        'cantidad', v_antes - greatest(v_antes - r.c, 0));
    end if;
  end loop;

  update pedidos set stock_descontado = true, stock_descontado_detalle = v_detalle where id = v_id;
  return ajustes;
end $function$;

-- Cambia el estado y mueve el stock en UNA sola transacción.
-- p_esperado: estado que veía quien pide el cambio; si ya es otro, no se toca nada.
-- resultado: ok | sin_cambio | no_encontrado | conflicto | transicion_invalida
create function public.cambiar_estado_pedido(p_pedido uuid, p_estado text, p_esperado text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_p public.pedidos%rowtype;
  v_ajustes jsonb := '[]'::jsonb;
  v_repuestos jsonb := '[]'::jsonb;
  v_sin_reponer integer := 0;
  r record;
begin
  -- Bloquea el pedido: dobles clics y el webhook de pago esperan su turno
  select * into v_p from pedidos where id = p_pedido for update;
  if not found then
    return jsonb_build_object('resultado', 'no_encontrado');
  end if;

  if v_p.estado = p_estado then
    return jsonb_build_object('resultado', 'sin_cambio', 'pedido', to_jsonb(v_p));
  end if;

  if p_esperado is not null and v_p.estado <> p_esperado then
    return jsonb_build_object('resultado', 'conflicto', 'estado_actual', v_p.estado);
  end if;

  if not coalesce(case v_p.estado
       when 'pendiente' then p_estado in ('pagado', 'cancelado')
       when 'pagado'    then p_estado in ('enviado', 'cancelado')
       when 'enviado'   then p_estado in ('entregado', 'cancelado')
       else false
     end, false) then
    return jsonb_build_object('resultado', 'transicion_invalida', 'estado_actual', v_p.estado);
  end if;

  if p_estado = 'cancelado' and v_p.stock_descontado then
    -- Mismo orden de bloqueo que descontar_stock_pedido, para no provocar interbloqueos
    for r in
      select x.producto_id, x.variante_id, x.con_variante, x.c
        from (
          select (d->>'producto_id')::uuid as producto_id, (d->>'variante_id')::uuid as variante_id,
                 false as con_variante, (d->>'cantidad')::int as c
            from jsonb_array_elements(v_p.stock_descontado_detalle) d
          union all
          -- Pedidos descontados antes de T-15: no hay detalle, se repone lo pedido
          select producto_id, variante_id, coalesce(variante_nombre,'') <> '', sum(cantidad)::int
            from pedido_items
           where pedido_id = p_pedido and v_p.stock_descontado_detalle is null
           group by 1,2,3
        ) x
       order by 1,2
    loop
      if r.variante_id is not null then
        update producto_variantes set stock = stock + r.c where id = r.variante_id;
      elsif not r.con_variante then
        update productos set stock = stock + r.c where id = r.producto_id;
      end if;

      -- Variante o producto que ya no existe: se cancela igual y se avisa para ajustar a mano
      if (r.variante_id is null and r.con_variante) or not found then
        v_sin_reponer := v_sin_reponer + r.c;
      elsif r.c > 0 then
        v_repuestos := v_repuestos || jsonb_build_object('producto_id', r.producto_id,
          'variante_id', r.variante_id, 'cantidad', r.c);
      end if;
    end loop;
  end if;

  update pedidos
     set estado = p_estado,
         stock_descontado = case when p_estado = 'cancelado' then false else stock_descontado end,
         stock_descontado_detalle = case when p_estado = 'cancelado' then null else stock_descontado_detalle end
   where id = p_pedido;

  -- Idempotente: si ya se había descontado, no hace nada
  if p_estado <> 'cancelado' then
    v_ajustes := descontar_stock_pedido(p_pedido::text);
  end if;

  select * into v_p from pedidos where id = p_pedido;

  return jsonb_build_object('resultado', 'ok', 'pedido', to_jsonb(v_p), 'ajustes', v_ajustes,
    'repuestos', v_repuestos, 'sin_reponer', v_sin_reponer);
end;
$$;

revoke all on function public.cambiar_estado_pedido(uuid, text, text) from public, anon, authenticated;
grant execute on function public.cambiar_estado_pedido(uuid, text, text) to service_role;
