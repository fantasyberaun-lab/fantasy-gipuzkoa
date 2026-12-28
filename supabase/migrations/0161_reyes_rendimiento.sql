-- 0161 · Torneo de Reyes: rendimiento de la lectura, la carga y el recálculo de equipos.
--
-- Qué arregla (todo es rendimiento, no cambia ninguna regla ni ningún resultado):
--   1) reyes_recalcular_equipos(): el UPDATE llamaba a reyes_clubs_equipo() (que agrupa TODOS los
--      jugadores) una vez por cada jugador, y el DELETE otra vez por cada equipo: O(n²). Ahora los clubs
--      se calculan una sola vez (CTE materializada) y el UPDATE solo toca las filas que cambian.
--   2) admin_reyes_estado(): sacaba los resultados de cada ronda con una subconsulta correlacionada por
--      jugador. Ahora se agrupan una vez (reyes_resultados) y se unen. Mismo JSON que en la 0154.
--   3) Índices que faltaban: la carga (admin_reyes_importar_jugadores) busca en `players` por FIDE ID y por
--      nombre en minúsculas para CADA participante, sin índice (lectura secuencial de players por cada
--      uno), y en reyes_jugadores por player_id.
--
-- Impacto en datos existentes: ninguno (solo índices y funciones). Aplicar con `npx supabase db push`
-- o pegándola en el SQL Editor. Es segura de repetir.

create index if not exists players_fide_id_idx on public.players (fide_id) where fide_id is not null;
create index if not exists players_nombre_lower_idx on public.players (lower(btrim(nombre)));
create index if not exists reyes_jugadores_player_idx on public.reyes_jugadores (player_id) where player_id is not null;

create or replace function public.reyes_recalcular_equipos()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_min integer;
  v_equipos integer;
begin
  select equipo_min_jugadores into v_min from reyes_evento where id = 1;

  -- Equipos que cumplen (se crean o se actualizan por nombre). Beraun (organizador) no opta al premio.
  insert into reyes_equipos (nombre, premio)
  select c.nombre, c.k !~ 'beraun' from public.reyes_clubs_equipo() c
  on conflict (lower(nombre)) do update set premio = excluded.premio;

  -- Cada jugador, al equipo de su club (o sin equipo si su club no llega al mínimo). Una sola pasada.
  with clubs as materialized (
    select c.k, q.id as equipo_id
    from public.reyes_clubs_equipo() c
    join reyes_equipos q on lower(q.nombre) = lower(c.nombre)
  ),
  destino as (
    select j.id as jugador_id, cl.equipo_id
    from reyes_jugadores j
    left join clubs cl on cl.k = lower(regexp_replace(btrim(coalesce(j.club, '')), '\s+', ' ', 'g'))
  )
  update reyes_jugadores j
  set equipo_id = d.equipo_id
  from destino d
  where j.id = d.jugador_id
    and j.equipo_id is distinct from d.equipo_id; -- pg_safeupdate (Supabase) exige WHERE

  -- Equipos que ya no cumplen: se borran salvo que alguna plantilla los use.
  with vigentes as materialized (select lower(c.nombre) as n from public.reyes_clubs_equipo() c)
  delete from reyes_equipos q
  where not exists (select 1 from vigentes v where v.n = lower(q.nombre))
    and not exists (select 1 from reyes_plantillas p where p.equipo_id = q.id);

  -- Las estrellas ya NO se calculan: las marca a mano el administrador (0153).

  select count(*) into v_equipos from public.reyes_clubs_equipo();
  return jsonb_build_object('equipos', v_equipos, 'minimo', v_min);
end;
$$;
revoke all on function public.reyes_recalcular_equipos() from public, anon, authenticated;

create or replace function public.admin_reyes_estado()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_e reyes_evento%rowtype;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  select * into v_e from reyes_evento where id = 1;
  return jsonb_build_object(
    'ok', true,
    'evento', to_jsonb(v_e),
    'equipos', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id, 'nombre', q.nombre, 'premio', q.premio,
        'jugadores', coalesce(n.n, 0)
      ) order by q.nombre), '[]'::jsonb)
      from reyes_equipos q
      left join (select equipo_id, count(*) as n from reyes_jugadores group by equipo_id) n on n.equipo_id = q.id),
    'jugadores', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', j.id, 'nombre', j.nombre, 'fide_id', j.fide_id, 'elo', j.elo, 'club', j.club, 'externo', j.externo, 'rank', j.rank_inicial, 'titulo', j.titulo,
        'sexo', j.sexo, 'equipo_id', j.equipo_id, 'inscrito', j.inscrito,
        'destacado', j.destacado, 'destacado_texto', j.destacado_texto,
        'precio', j.precio, 'precio_manual', j.precio_manual,
        'player_id', j.player_id,
        'sexo_conocido', coalesce(p.sexo is not null, false),
        'anio_conocido', coalesce(p.anio_nacimiento is not null, false),
        'rondas', coalesce(rr.rondas, '{}'::jsonb)
      ) order by j.elo desc nulls last, j.nombre), '[]'::jsonb)
      from reyes_jugadores j
      left join players p on p.id = j.player_id
      left join (
        select r.jugador_id, jsonb_object_agg(r.ronda::text, r.resultado) as rondas
        from reyes_resultados r group by r.jugador_id
      ) rr on rr.jugador_id = j.id),
    'plantillas', (select count(*) from reyes_plantillas),
    'en_prueba', (select count(*) from reyes_preview)
  );
end;
$$;
revoke all on function public.admin_reyes_estado() from public, anon;
grant execute on function public.admin_reyes_estado() to authenticated;
