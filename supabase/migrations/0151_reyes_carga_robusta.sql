-- 0151: Torneo de Reyes, carga de participantes más robusta (corrige la 0150, ya aplicada: NO se edita).
--
-- Síntoma: al pulsar "Cargar jugadores" en Admin > Reyes salía "No se pudo completar la acción." sin más
-- detalle (la pantalla se tragaba el error real de la base de datos).
--
-- Cambios (todo `create or replace`, sin tocar datos ni esquema, idempotente; el evento sigue como esté):
--   1) reyes_clubs_equipo(): función de solo lectura con los clubs que cumplen el mínimo (sustituye a la
--      tabla temporal que usaba reyes_recalcular_equipos en 0150, una fuente de fallos posibles).
--   2) reyes_recalcular_equipos(): misma lógica que en 0150, apoyada en esa función (sin tabla temporal).
--   3) admin_reyes_importar_jugadores(): cada participante se procesa en su propio bloque con captura de
--      errores. Si uno falla (nombre repetido, dato raro...), se deshace SOLO ese jugador, se sigue con el
--      resto y se devuelve la lista de errores ("errores") con el mensaje técnico, en vez de abortar la
--      carga entera.
-- Impacto en datos existentes: ninguno. Aplicar con `npx supabase db push` o pegándola en el SQL Editor.

create or replace function public.reyes_clubs_equipo()
returns table (k text, nombre text, n integer)
language sql
stable
security definer set search_path = public
as $$
  select lower(regexp_replace(btrim(j.club), '\s+', ' ', 'g')),
         mode() within group (order by btrim(j.club)),
         count(*)::integer
  from reyes_jugadores j
  where j.inscrito and j.club is not null and btrim(j.club) <> ''
  group by 1
  having count(*) > (select e.equipo_min_jugadores from reyes_evento e where e.id = 1);
$$;
revoke all on function public.reyes_clubs_equipo() from public, anon, authenticated;

create or replace function public.reyes_recalcular_equipos()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_min integer;
  v_estrellas integer;
  v_equipos integer;
begin
  select equipo_min_jugadores, estrellas_n into v_min, v_estrellas from reyes_evento where id = 1;

  -- Equipos que cumplen (se crean o se actualizan por nombre). Beraun (organizador) no opta al premio.
  insert into reyes_equipos (nombre, premio)
  select c.nombre, c.k !~ 'beraun' from public.reyes_clubs_equipo() c
  on conflict (lower(nombre)) do update set premio = excluded.premio;

  -- Cada jugador, al equipo de su club (o sin equipo si su club no llega al mínimo).
  update reyes_jugadores j
  set equipo_id = (
    select q.id
    from public.reyes_clubs_equipo() c
    join reyes_equipos q on lower(q.nombre) = lower(c.nombre)
    where c.k = lower(regexp_replace(btrim(coalesce(j.club, '')), '\s+', ' ', 'g'))
    limit 1
  );

  -- Equipos que ya no cumplen: se borran salvo que alguna plantilla los use.
  delete from reyes_equipos q
  where not exists (select 1 from public.reyes_clubs_equipo() c where lower(c.nombre) = lower(q.nombre))
    and not exists (select 1 from reyes_plantillas p where p.equipo_id = q.id);

  -- Estrellas ("jugadores a seguir"): los de mayor Elo.
  update reyes_jugadores j set destacado = false where j.destacado;
  update reyes_jugadores j set destacado = true
  where j.id in (
    select x.id from reyes_jugadores x where x.inscrito and x.elo is not null
    order by x.elo desc, x.nombre limit v_estrellas
  );

  select count(*) into v_equipos from public.reyes_clubs_equipo();
  return jsonb_build_object('equipos', v_equipos, 'minimo', v_min);
end;
$$;
revoke all on function public.reyes_recalcular_equipos() from public, anon, authenticated;

create or replace function public.admin_reyes_importar_jugadores(p_jugadores jsonb)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  r jsonb;
  v_nombre text;
  v_fide text;
  v_elo integer;
  v_club text;
  v_sexo text;
  v_anio integer;
  v_pid uuid;
  v_p players%rowtype;
  v_id uuid;
  v_nuevos integer := 0;
  v_act integer := 0;
  v_alta integer := 0;
  v_vinc integer := 0;
  v_n integer;
  v_errores jsonb := '[]'::jsonb;
  v_eq jsonb;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  if p_jugadores is null or jsonb_typeof(p_jugadores) <> 'array' then
    return jsonb_build_object('ok', false, 'mensaje', 'Lista de jugadores no válida.');
  end if;

  for r in select value from jsonb_array_elements(p_jugadores) loop
    v_nombre := nullif(btrim(r->>'nombre'), '');
    if v_nombre is null then continue; end if;

    begin  -- un fallo en un jugador deshace solo a ese jugador
      v_fide := nullif(btrim(coalesce(r->>'fide_id', '')), '');
      if v_fide is not null and v_fide !~ '^[0-9]+$' then v_fide := null; end if;
      v_elo := case when (r->>'elo') ~ '^[0-9]{3,4}$' then (r->>'elo')::integer else null end;
      v_club := nullif(btrim(coalesce(r->>'club', '')), '');
      v_sexo := case when (r->>'sexo') in ('M', 'F') then r->>'sexo' else null end;
      v_anio := case when (r->>'anio_nacimiento') ~ '^(19|20)[0-9]{2}$'
                      and (r->>'anio_nacimiento')::integer <= extract(year from current_date)::integer
                     then (r->>'anio_nacimiento')::integer else null end;

      -- Jugador del juego: por FIDE ID y, si no hay, por nombre exacto.
      v_pid := null;
      if v_fide is not null then
        select p.id into v_pid from players p where p.fide_id = v_fide limit 1;
      end if;
      if v_pid is null then
        select p.id into v_pid from players p
        where lower(btrim(p.nombre)) = lower(v_nombre) and (v_fide is null or p.fide_id is null) limit 1;
      end if;

      if v_pid is null then
        insert into players (nombre, club, categoria, elo, fide_id, anio_nacimiento, edad, sexo, valor_mercado, activo)
        values (
          v_nombre, v_club, '3'::categoria, coalesce(v_elo, 0), v_fide, v_anio,
          case when v_anio is not null then extract(year from current_date)::integer - v_anio end,
          v_sexo, public.calcular_valor_inicial(coalesce(v_elo, 0), v_anio), false
        )
        returning id into v_pid;
        v_alta := v_alta + 1;
      else
        update players p set
          sexo = coalesce(p.sexo, v_sexo),
          anio_nacimiento = coalesce(p.anio_nacimiento, v_anio),
          edad = coalesce(p.edad, case when v_anio is not null then extract(year from current_date)::integer - v_anio end),
          fide_id = coalesce(p.fide_id, v_fide)
        where p.id = v_pid;
        v_vinc := v_vinc + 1;
      end if;
      select * into v_p from players where id = v_pid;

      -- Jugador del evento.
      v_id := null;
      select j.id into v_id from reyes_jugadores j where j.player_id = v_pid;
      if v_id is null and v_fide is not null then
        select j.id into v_id from reyes_jugadores j where j.fide_id = v_fide;
      end if;
      if v_id is null then
        select j.id into v_id from reyes_jugadores j where lower(j.nombre) = lower(v_nombre);
      end if;

      if v_id is null then
        insert into reyes_jugadores (nombre, fide_id, elo, club, sexo, precio, player_id)
        values (v_nombre, v_fide, case when v_p.elo > 0 then v_p.elo else v_elo end, v_club,
                coalesce(v_p.sexo, 'M'), v_p.valor_mercado, v_pid)
        on conflict do nothing;
        get diagnostics v_n = row_count;
        v_nuevos := v_nuevos + v_n;
      else
        update reyes_jugadores j set
          nombre = v_nombre,
          fide_id = coalesce(v_fide, j.fide_id),
          elo = case when v_p.elo > 0 then v_p.elo else coalesce(v_elo, j.elo) end,
          club = coalesce(v_club, j.club),
          sexo = coalesce(v_p.sexo, j.sexo),
          player_id = v_pid,
          precio = case when j.precio_manual then j.precio else v_p.valor_mercado end
        where j.id = v_id;
        v_act := v_act + 1;
      end if;
    exception when others then
      if jsonb_array_length(v_errores) < 10 then
        v_errores := v_errores || jsonb_build_array(v_nombre || ': ' || sqlerrm);
      end if;
    end;
  end loop;

  v_eq := public.reyes_recalcular_equipos();
  return jsonb_build_object('ok', true, 'nuevos', v_nuevos, 'actualizados', v_act,
                            'altas_players', v_alta, 'vinculados', v_vinc, 'errores', v_errores) || v_eq;
end;
$$;
revoke all on function public.admin_reyes_importar_jugadores(jsonb) from public, anon;
grant execute on function public.admin_reyes_importar_jugadores(jsonb) to authenticated;
