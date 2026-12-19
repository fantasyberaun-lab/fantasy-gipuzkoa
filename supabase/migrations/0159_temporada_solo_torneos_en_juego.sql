-- 0159: Temporada nueva: solo cuentan los torneos SIN ARCHIVAR (para empezar con el Open de Reyes).
--
-- Decisión del usuario: al empezar un torneo nuevo se vacían las plantillas y se empieza solo con
-- jugadores que participen en los torneos en juego, conservando históricos, niveles y logros.
--   1. jugador_inscrito(): antes valía cualquier torneo, también los archivados. Ahora solo los que
--      están sin archivar. La usan fichar_jugador, asignar_plantilla_inicial y el mercado de las ligas
--      privadas, así que plantillas iniciales, mercado y fichajes pasan a usar solo jugadores en juego.
--   2. clasificacion(): antes sumaba todos los puntos de siempre. Ahora solo los de jornadas de torneos
--      sin archivar. Los puntos antiguos NO se borran: siguen en team_matchday_points y en el Histórico
--      (clasificacion_archivos, "Primera liga").
-- Impacto en datos: ninguno (no escribe filas). Efecto inmediato: como hoy todos los torneos están
-- archivados, la clasificación actual sale a 0 para todos y nadie se puede fichar hasta que haya un
-- torneo en juego. Niveles, XP, misiones, logros e históricos no se tocan.
-- Aplicar con `supabase db push` o pegándola en el SQL Editor.

create or replace function public.jugador_inscrito(p_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from tournament_players tp
    join tournaments t on t.id = tp.tournament_id
    where tp.player_id = p_player_id
      and t.archivado_en is null
  );
$$;

create or replace function public.clasificacion(p_league_id uuid)
returns table(equipo_id uuid, nombre_equipo text, nombre_manager text, puntos_totales integer, historial_puntos jsonb, puntos_sancion integer)
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    ft.id as equipo_id,
    ft.nombre as nombre_equipo,
    pr.nombre as nombre_manager,
    (coalesce(sum(tmp.puntos), 0) - coalesce(sanc.puntos, 0))::integer as puntos_totales,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', tmp.matchday_id,
          'jornada', tmp.jornada,
          'torneo', tmp.torneo,
          'puntos', tmp.puntos,
          'creada', tmp.creada
        )
        order by tmp.creada, tmp.matchday_id
      ) filter (where tmp.matchday_id is not null),
      '[]'::jsonb
    ) as historial_puntos,
    coalesce(sanc.puntos, 0)::integer as puntos_sancion
  from fantasy_teams ft
  join profiles pr on pr.id = ft.owner_id
  left join (
    -- Solo los equipos de ESTA liga y solo jornadas de torneos sin archivar (0159).
    select t.fantasy_team_id, t.matchday_id, t.jornada, t.torneo, t.puntos, t.creada
    from team_matchday_points t
    where t.fantasy_team_id = any (
      array(select f2.id from fantasy_teams f2 where f2.league_id = p_league_id)
    )
      and exists (
        select 1
        from matchdays m
        join tournaments tor on tor.id = m.tournament_id
        where m.id = t.matchday_id
          and tor.archivado_en is null
      )
  ) tmp on tmp.fantasy_team_id = ft.id
  left join lateral (
    select sum(s.cantidad) as puntos
    from liga_sanciones s
    where s.fantasy_team_id = ft.id and s.tipo = 'puntos'
  ) sanc on true
  where ft.league_id = p_league_id
    and exists (
      select 1 from fantasy_teams mio
      where mio.league_id = p_league_id and mio.owner_id = auth.uid()
    )
  group by ft.id, ft.nombre, pr.nombre, sanc.puntos;
$$;
