-- T-05: confirmación atómica de pagos y registro de pagos para revisión

create table public.pagos_revision (
  id            uuid primary key default gen_random_uuid(),
  pedido_id     uuid references public.pedidos(id) on delete set null,
  folio         text not null,
  referencia    text not null,
  motivo        text not null check (motivo in (
                  'pagado_pero_cancelado', 'segundo_pago', 'monto_distinto',
                  'pedido_no_es_tarjeta', 'sin_pedido')),
  monto         numeric,
  total_pedido  numeric,
  estado_pedido text,
  created_at    timestamptz not null default now(),
  resuelto_at   timestamptz,
  unique (referencia, motivo)
);

alter table public.pagos_revision enable row level security;
revoke all on table public.pagos_revision from anon, authenticated;
grant select, insert, update on table public.pagos_revision to service_role;

create function public.confirmar_pago_pedido(p_folio text, p_referencia text, p_monto numeric)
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

  return jsonb_build_object(
    'resultado', v_resultado,
    'ajustes', v_ajustes,
    'pedido', case when v_resultado = 'pagado' then to_jsonb(v_p) end
  );
end;
$$;

revoke all on function public.confirmar_pago_pedido(text, text, numeric) from public, anon, authenticated;
grant execute on function public.confirmar_pago_pedido(text, text, numeric) to service_role;
