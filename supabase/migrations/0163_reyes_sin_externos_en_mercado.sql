-- 0163: Torneo de Reyes: los «Jugador externo <nº>» ya no se pueden fichar.
--
-- Son las filas anónimas de menores de 14 años (0154). En la lista de Fichajes quedaban mal, así que
-- se quitan del mercado. No se borran: siguen contando para el número de inscritos de su club (equipos)
-- y para la clasificación por equipos del torneo real.
--
-- Datos existentes: ninguna plantilla guardada los tenía al aplicar esto. Si alguna los tuviera,
-- habría que quitarlos para volver a guardarla.
--
-- Requiere 0162. Aplicar con `supabase db push` o en el SQL Editor.

-- Guardar mi plantilla EN ESA LIGA (validaciones de 0162 + sin jugadores externos).
create or replace function public.guardar_plantilla_reyes(
  p_equipo uuid, p_jugadores uuid[], p_capitan uuid, p_league_id uuid default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_liga uuid;
  v_e reyes_evento%rowtype;
  v_ids uuid[];
  v_n integer;
  v_validos integer;
  v_fuera integer;
  v_jugadoras integer;
  v_coste numeric;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'mensaje', 'Inicia sesión para guardar tu plantilla.');
  end if;
  if not public.reyes_activo_para(v_uid) then
    return jsonb_build_object('ok', false, 'mensaje', 'El evento no está activo.');
  end if;
  v_liga := coalesce(p_league_id, public.reyes_liga_por_defecto(v_uid));
  if not public.reyes_es_de_liga(v_uid, v_liga) then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo puedes hacer plantilla en una liga en la que juegas.');
  end if;
  select * into v_e from reyes_evento where id = 1;
  if now() >= v_e.cierre then
    return jsonb_build_object('ok', false, 'mensaje', 'Las plantillas ya están cerradas.');
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(coalesce(p_jugadores, '{}')) x;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 1 then
    return jsonb_build_object('ok', false, 'mensaje', 'Ficha al menos un jugador.');
  end if;
  if v_n > v_e.max_jugadores then
    return jsonb_build_object('ok', false, 'mensaje',
      format('Máximo %s jugadores por plantilla.', v_e.max_jugadores));
  end if;
  if p_capitan is null or not (p_capitan = any (v_ids)) then
    return jsonb_build_object('ok', false, 'mensaje', 'Elige un capitán entre tus jugadores.');
  end if;
  if p_equipo is not null and not exists (select 1 from reyes_equipos where id = p_equipo) then
    return jsonb_build_object('ok', false, 'mensaje', 'Ese equipo no existe.');
  end if;

  select count(*), coalesce(sum(j.precio), 0),
         count(*) filter (where j.equipo_id is not null and j.equipo_id is distinct from p_equipo),
         count(*) filter (where j.sexo = 'F')
  into v_validos, v_coste, v_fuera, v_jugadoras
  from reyes_jugadores j
  where j.id = any (v_ids) and j.inscrito and not j.externo;

  if v_validos <> v_n then
    return jsonb_build_object('ok', false, 'mensaje', 'Algún jugador ya no se puede fichar.');
  end if;
  if v_fuera > 0 then
    return jsonb_build_object('ok', false, 'mensaje',
      'Solo puedes fichar jugadores del equipo elegido o jugadores sin equipo.');
  end if;
  if v_jugadoras > v_e.max_jugadoras then
    return jsonb_build_object('ok', false, 'mensaje',
      format('Máximo %s jugadoras por plantilla.', v_e.max_jugadoras));
  end if;
  if v_coste > v_e.presupuesto then
    return jsonb_build_object('ok', false, 'mensaje', 'Te pasas del presupuesto.');
  end if;

  insert into reyes_plantillas (user_id, league_id, equipo_id, capitan_id)
  values (v_uid, v_liga, p_equipo, p_capitan)
  on conflict (user_id, league_id) do update
    set equipo_id = excluded.equipo_id, capitan_id = excluded.capitan_id, updated_at = now();
  delete from reyes_plantilla_jugadores where user_id = v_uid and league_id = v_liga;
  insert into reyes_plantilla_jugadores (user_id, league_id, jugador_id)
  select v_uid, v_liga, x from unnest(v_ids) x;

  return jsonb_build_object('ok', true, 'coste', v_coste);
end;
$$;
revoke all on function public.guardar_plantilla_reyes(uuid, uuid[], uuid, uuid) from public, anon;
grant execute on function public.guardar_plantilla_reyes(uuid, uuid[], uuid, uuid) to authenticated;
