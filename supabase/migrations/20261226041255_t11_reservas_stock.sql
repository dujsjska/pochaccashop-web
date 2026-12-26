-- T-11: reserva temporal de stock para evitar sobreventa
--
-- El stock físico se sigue descontando solo al pagar. Aquí se "aparta": disponible = stock - apartado.
-- Un pedido aparta sus piezas mientras está 'pendiente' y su reserva no ha vencido, o si ya está
-- pagado y todavía no se le descuenta el stock. Cancelar o borrar el pedido libera la reserva solo.

alter table public.pedidos add column reserva_expira_at timestamptz;

create index if not exists pedido_items_producto_idx on public.pedido_items (producto_id);

-- Valida y aparta (o renueva) las piezas de un pedido pendiente en una sola transacción.
-- Devuelve { ok: true } o { ok: false, faltantes: [{ producto_id, variante_id, disponible }] }.
create function public.reservar_stock_pedido(p_pedido uuid, p_horas integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_p public.pedidos%rowtype;
  v_stock integer;
  v_apartado integer;
  r record;
  v_faltantes jsonb := '[]'::jsonb;
begin
  if p_horas is null or p_horas < 1 then
    raise exception 'HORAS_INVALIDAS';
  end if;

  select * into v_p from pedidos where id = p_pedido and estado = 'pendiente' for update;
  if not found then
    raise exception 'PEDIDO_NO_PENDIENTE';
  end if;

  -- Mismo orden de bloqueo que descontar_stock_pedido, para no provocar interbloqueos
  for r in
    select producto_id, variante_id, coalesce(variante_nombre,'') <> '' as con_variante, sum(cantidad)::int as c
    from pedido_items where pedido_id = p_pedido
    group by 1,2,3 order by 1,2
  loop
    v_stock := null;
    if r.variante_id is not null then
      select stock into v_stock from producto_variantes where id = r.variante_id and activo for no key update;
    elsif not r.con_variante then
      select stock into v_stock from productos where id = r.producto_id and activo for no key update;
    end if;

    -- Se cuenta DESPUÉS del bloqueo: así ve las reservas que otra compra acaba de confirmar
    select coalesce(sum(i.cantidad), 0) into v_apartado
      from pedido_items i
      join pedidos o on o.id = i.pedido_id
     where i.producto_id = r.producto_id
       and i.variante_id is not distinct from r.variante_id
       and (coalesce(i.variante_nombre,'') <> '') = r.con_variante
       and o.id <> p_pedido
       and ((o.estado = 'pendiente' and o.reserva_expira_at > now())
            or (o.estado in ('pagado','enviado','entregado') and not o.stock_descontado))
       -- Un pago con tarjeta que el mismo cliente dejó a medias no le estorba a su nuevo intento
       and not (o.estado = 'pendiente' and o.metodo_pago = 'tarjeta' and o.user_id is not distinct from v_p.user_id);

    if coalesce(v_stock, 0) - v_apartado < r.c then
      v_faltantes := v_faltantes || jsonb_build_object('producto_id', r.producto_id, 'variante_id', r.variante_id,
        'disponible', greatest(coalesce(v_stock, 0) - v_apartado, 0));
    end if;
  end loop;

  if jsonb_array_length(v_faltantes) > 0 then
    return jsonb_build_object('ok', false, 'faltantes', v_faltantes);
  end if;

  update pedidos set reserva_expira_at = now() + make_interval(hours => p_horas) where id = p_pedido;

  -- El intento nuevo reemplaza a los anteriores con tarjeta: se libera lo que apartaban.
  -- skip locked: si uno se está pagando en este momento, no se toca ni se espera
  update pedidos set reserva_expira_at = null
   where id in (
     select o.id from pedidos o
      where o.id <> p_pedido and o.user_id = v_p.user_id and o.metodo_pago = 'tarjeta'
        and o.estado = 'pendiente' and o.reserva_expira_at is not null
        and exists (select 1 from pedido_items a join pedido_items b on b.producto_id = a.producto_id
                     where a.pedido_id = o.id and b.pedido_id = p_pedido
                       and a.variante_id is not distinct from b.variante_id)
      for update skip locked);

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.reservar_stock_pedido(uuid, integer) from public, anon, authenticated;
grant execute on function public.reservar_stock_pedido(uuid, integer) to service_role;

-- Un pago que llega con la reserva vencida puede no alcanzar stock: queda registrado para revisión
alter table public.pagos_revision drop constraint pagos_revision_motivo_check;
alter table public.pagos_revision add constraint pagos_revision_motivo_check
  check (motivo in ('pagado_pero_cancelado', 'segundo_pago', 'monto_distinto',
                    'pedido_no_es_tarjeta', 'sin_pedido', 'stock_insuficiente'));

-- Igual que en T-05; solo se agrega el registro de 'stock_insuficiente'
create or replace function public.confirmar_pago_pedido(p_folio text, p_referencia text, p_monto numeric)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_p public.pedidos%rowtype;
  v_resultado text;
  v_ajustes jsonb := '[]'::jsonb;
begin
  if coalesce(p_folio, '') = '' or coalesce(p_referencia, '') = '' then
    raise exception 'FOLIO_Y_REFERENCIA_REQUERIDOS';
  end if;

  -- Bloquea el pedido: las notificaciones simultáneas esperan su turno
  select * into v_p from pedidos where folio = p_folio for update;

  if not found then
    v_resultado := 'sin_pedido';

  elsif v_p.metodo_pago is distinct from 'tarjeta' then
    v_resultado := 'pedido_no_es_tarjeta';

  elsif v_p.estado = 'cancelado' then
    v_resultado := 'pagado_pero_cancelado';   -- no se revive ni se descuenta

  elsif v_p.estado <> 'pendiente' then
    -- Ya estaba pagado. Otra referencia del mismo tipo (orden/pago) = posible doble cobro.
    -- Una orden y su pago son el mismo cobro, por eso no se comparan entre sí.
    if v_p.referencia_pago is not null
       and v_p.referencia_pago <> p_referencia
       and (v_p.referencia_pago like 'ORD%') = (p_referencia like 'ORD%') then
      v_resultado := 'segundo_pago';
    else
      v_resultado := 'ya_pagado';
    end if;

    if not v_p.stock_descontado then
      v_ajustes := descontar_stock_pedido(v_p.id::text);
      if v_resultado = 'ya_pagado' then v_resultado := 'stock_completado'; end if;
    end if;

  elsif p_monto is null or v_p.total is null or abs(p_monto - v_p.total) > 0.01 then
    v_resultado := 'monto_distinto';

  else
    update pedidos set estado = 'pagado', referencia_pago = p_referencia
     where id = v_p.id
     returning * into v_p;
    -- Misma transacción: si el descuento falla, el pedido sigue 'pendiente'
    v_ajustes := descontar_stock_pedido(v_p.id::text);
    v_resultado := 'pagado';
  end if;

  if v_resultado in ('pagado_pero_cancelado', 'segundo_pago', 'monto_distinto',
                     'pedido_no_es_tarjeta', 'sin_pedido') then
    insert into pagos_revision (pedido_id, folio, referencia, motivo, monto, total_pedido, estado_pedido)
    values (v_p.id, p_folio, p_referencia, v_resultado, p_monto, v_p.total, v_p.estado)
    on conflict (referencia, motivo) do nothing;
  end if;

  if exists (select 1 from jsonb_array_elements(v_ajustes) a
              where (a->>'antes')::int < (a->>'cantidad')::int) then
    insert into pagos_revision (pedido_id, folio, referencia, motivo, monto, total_pedido, estado_pedido)
    values (v_p.id, p_folio, p_referencia, 'stock_insuficiente', p_monto, v_p.total, v_p.estado)
    on conflict (referencia, motivo) do nothing;
  end if;

  return jsonb_build_object(
    'resultado', v_resultado,
    'ajustes', v_ajustes,
    'pedido', case when v_resultado = 'pagado' then to_jsonb(v_p) end
  );
end;
$$;
