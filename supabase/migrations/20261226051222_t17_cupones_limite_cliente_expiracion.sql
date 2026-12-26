-- T-17: límite de usos de cupón por cliente y expiración de pedidos pendientes con cupón

-- null = sin límite por cliente
alter table public.cupones add column limite_usos_por_cliente integer
  check (limite_usos_por_cliente is null or limite_usos_por_cliente >= 1);

create index if not exists pedidos_cupon_cliente_idx on public.pedidos (user_id, cupon_codigo)
  where cupon_codigo is not null;

-- Igual que en producción; en el alta agrega el límite por cliente
create or replace function public.cupon_usos_pedido()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_limite integer;
  v_creado timestamptz;
begin
  if tg_op = 'INSERT' then
    if new.cupon_codigo is not null and new.estado <> 'cancelado' then
      -- El update bloquea la fila del cupón: las compras simultáneas con él pasan de una en una
      update cupones
         set usos_actuales = usos_actuales + 1
       where codigo = new.cupon_codigo
         and activo
         and (fecha_expiracion is null or fecha_expiracion > now())
         and (limite_usos is null or usos_actuales < limite_usos)
      returning limite_usos_por_cliente, created_at into v_limite, v_creado;
      if not found then
        raise exception 'CUPON_NO_DISPONIBLE';
      end if;
      -- Se cuenta DESPUÉS del bloqueo: así ve el pedido que otra compra acaba de confirmar.
      -- created_at: un cupón borrado y vuelto a crear con el mismo código empieza de cero
      if v_limite is not null and new.user_id is not null
         and (select count(*) from pedidos
               where user_id = new.user_id and cupon_codigo = new.cupon_codigo
                 and estado <> 'cancelado' and created_at >= v_creado) >= v_limite then
        raise exception 'CUPON_LIMITE_CLIENTE';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.cupon_codigo is not null then
      if old.estado <> 'cancelado' and new.estado = 'cancelado' then
        update cupones set usos_actuales = greatest(usos_actuales - 1, 0)
         where codigo = new.cupon_codigo and created_at <= new.created_at;
      elsif old.estado = 'cancelado' and new.estado <> 'cancelado' then
        update cupones set usos_actuales = usos_actuales + 1
         where codigo = new.cupon_codigo and created_at <= new.created_at;
      end if;
    end if;
    return new;
  end if;

  if old.cupon_codigo is not null and old.estado <> 'cancelado' then
    update cupones set usos_actuales = greatest(usos_actuales - 1, 0)
     where codigo = old.cupon_codigo and created_at <= old.created_at;
  end if;
  return old;
end;
$function$;

-- Cancela los pedidos sin pagar cuyo plazo venció; el trigger de arriba libera el cupón.
-- SPEI: 24 h para transferir + 24 h de margen para que la tienda confirme el pago a mano.
-- Tarjeta/OXXO: mínimo 72 h (vigencia de la ficha) y 48 h después del último intento.
-- Un pago de Mercado Pago que llegue después queda en pagos_revision ('pagado_pero_cancelado').
create function public.expirar_pedidos_pendientes()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_total integer;
begin
  update pedidos set estado = 'cancelado', reserva_expira_at = null
   where id in (
     select id from pedidos
      where estado = 'pendiente' and cupon_codigo is not null and not stock_descontado
        and case metodo_pago
              when 'spei' then
                now() > coalesce(reserva_expira_at, created_at + interval '24 hours') + interval '24 hours'
              when 'tarjeta' then
                now() > greatest(created_at + interval '72 hours', reserva_expira_at + interval '48 hours')
              else false
            end
      -- Si alguien lo está pagando o cambiando en este momento, se revisa en la siguiente vuelta
      for update skip locked);
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;

revoke all on function public.expirar_pedidos_pendientes() from public, anon, authenticated;
grant execute on function public.expirar_pedidos_pendientes() to service_role;

create extension if not exists pg_cron;
select cron.schedule('expirar-pedidos-pendientes', '*/15 * * * *', 'select public.expirar_pedidos_pendientes()');
