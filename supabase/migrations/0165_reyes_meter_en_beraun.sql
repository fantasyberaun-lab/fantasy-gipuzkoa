-- 0165 · Torneo de Reyes: meter a mano a un jugador en el equipo Beraun Bera desde el panel.
--
-- La 0164 dejó Beraun Bera como equipo fijo y creó reyes_jugadores.club_forzado, pero los 8 primeros nombres
-- se marcaron en la propia migración. Este año se apuntarán más y otros años serán otras personas, así que
-- ahora se hace desde Admin > Reyes > «Estrellas, títulos y equipo» (sin migración):
--   1) admin_reyes_jugador_editar() acepta una clave nueva, "club_forzado": "Beraun Bera" o null.
--      Con valor: pone ese club al jugador al momento (y sobrevive a las recargas de Chess-Results, que
--      reyes_recalcular_equipos() corrige con el evento en marcha). Con null: se quita la marca (el club
--      vuelve a ser el de Chess-Results en la próxima carga). Solo se admite "Beraun Bera" o null.
--      Al meterlo se guarda su club de Chess-Results en reyes_jugadores.club_original (columna nueva) y al
--      quitar la marca se restaura, así que sale del equipo al momento. Quien no tenga club_original (los
--      de la 0164) conserva el club que tenga hasta la próxima carga.
--      Después recalcula los equipos para que el cambio se vea al instante.
--   2) admin_reyes_estado() devuelve club_forzado de cada jugador para pintar el botón en el panel.
--
-- Impacto en datos: ninguno al aplicarla (solo funciones). Los 8 jugadores de la 0164 siguen marcados;
-- se pueden desmarcar desde el panel. Si en otra edición se conservan las filas de jugadores, conviene
-- desmarcar los que ya no sean de Beraun Bera. Es segura de repetir.
-- Aplicar con `supabase db push` o pegándola en el SQL Editor.

alter table public.reyes_jugadores add column if not exists club_original text;

create or replace function public.admin_reyes_jugador_editar(p_id uuid, p_datos jsonb)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  if p_id is null or p_datos is null or jsonb_typeof(p_datos) <> 'object' then
    return jsonb_build_object('ok', false, 'mensaje', 'Datos no válidos.');
  end if;
  if p_datos ? 'titulo' and nullif(p_datos->>'titulo', '') is not null
     and (p_datos->>'titulo') not in ('GM', 'IM', 'FM', 'CM', 'WGM', 'WIM', 'WFM', 'WCM') then
    return jsonb_build_object('ok', false, 'mensaje', 'Título no válido.');
  end if;
  if p_datos ? 'sexo' and (p_datos->>'sexo') not in ('M', 'F') then
    return jsonb_build_object('ok', false, 'mensaje', 'Sexo no válido.');
  end if;
  if p_datos ? 'club_forzado' and nullif(p_datos->>'club_forzado', '') is not null
     and (p_datos->>'club_forzado') <> 'Beraun Bera' then
    return jsonb_build_object('ok', false, 'mensaje', 'Club no válido.');
  end if;

  update reyes_jugadores j set
    titulo = case when p_datos ? 'titulo' then nullif(p_datos->>'titulo', '') else j.titulo end,
    destacado = case when p_datos ? 'destacado' then coalesce((p_datos->>'destacado')::boolean, false) else j.destacado end,
    destacado_texto = case when p_datos ? 'destacado_texto' then nullif(btrim(p_datos->>'destacado_texto'), '') else j.destacado_texto end,
    sexo = case when p_datos ? 'sexo' then p_datos->>'sexo' else j.sexo end,
    club_forzado = case when p_datos ? 'club_forzado' then nullif(p_datos->>'club_forzado', '') else j.club_forzado end,
    -- Al forzar se recuerda el club anterior (solo si era otro); al quitar la marca se olvida.
    club_original = case
      when p_datos ? 'club_forzado' and nullif(p_datos->>'club_forzado', '') is not null
        then coalesce(j.club_original, case when j.club is distinct from p_datos->>'club_forzado' then j.club end)
      when p_datos ? 'club_forzado' then null
      else j.club_original end,
    club = case
      when p_datos ? 'club_forzado' and nullif(p_datos->>'club_forzado', '') is not null then p_datos->>'club_forzado'
      when p_datos ? 'club_forzado' then coalesce(j.club_original, j.club)
      else j.club end
  where j.id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'mensaje', 'Jugador no encontrado.');
  end if;

  -- El equipo depende del club: se recalcula para que el cambio se vea al momento.
  if p_datos ? 'club_forzado' then
    perform public.reyes_recalcular_equipos();
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_reyes_jugador_editar(uuid, jsonb) from public, anon;
grant execute on function public.admin_reyes_jugador_editar(uuid, jsonb) to authenticated;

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
        'id', j.id, 'nombre', j.nombre, 'fide_id', j.fide_id, 'elo', j.elo, 'club', j.club, 'club_forzado', j.club_forzado, 'externo', j.externo, 'rank', j.rank_inicial, 'titulo', j.titulo,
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
