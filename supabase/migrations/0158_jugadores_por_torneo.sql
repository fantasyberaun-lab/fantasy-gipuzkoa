-- 0158: Qué jugadores salen en la pestaña Jugadores, decidido desde Admin (sin migraciones).
--
-- Un interruptor "Mostrar en la pestaña Jugadores":
--   * en cada torneo (tournaments.mostrar_en_jugadores), para sus inscritos (tournament_players);
--   * en el Torneo de Reyes (reyes_evento.mostrar_en_jugadores), para sus inscritos
--     (reyes_jugadores, enlazados con su jugador del juego por player_id).
-- La pestaña Jugadores enseña la unión de los inscritos de todo lo activado. Si no hay nada
-- activado, enseña a todos los jugadores, como hasta ahora. Los torneos archivados no cuentan.
--
-- Los inscritos se siguen actualizando como siempre (Admin > Torneos, Admin > Reyes importando
-- de Chess-Results): la pestaña los lee en el momento, así que no hacen falta más migraciones.
--
-- Impacto en datos: añade dos columnas con valor false (no cambia nada hasta que se activen).

alter table public.tournaments
  add column if not exists mostrar_en_jugadores boolean not null default false;
alter table public.reyes_evento
  add column if not exists mostrar_en_jugadores boolean not null default false;

-- Filtro de la pestaña Jugadores: { filtrar, torneos: [nombres], ids: [player ids] }.
-- filtrar = false -> se enseñan todos.
create or replace function public.jugadores_visibles()
returns jsonb
language sql
stable
security definer set search_path = public
as $$
  with fuentes as (
    select t.nombre, tp.player_id
    from tournaments t
    left join tournament_players tp on tp.tournament_id = t.id
    where t.mostrar_en_jugadores and t.archivado_en is null
    union all
    select e.nombre, j.player_id
    from reyes_evento e
    left join reyes_jugadores j on j.inscrito and j.player_id is not null
    where e.id = 1 and e.mostrar_en_jugadores
  )
  select jsonb_build_object(
    'filtrar', exists (select 1 from fuentes),
    'torneos', coalesce((select jsonb_agg(distinct f.nombre) from fuentes f), '[]'::jsonb),
    'ids', coalesce((select jsonb_agg(distinct f.player_id) from fuentes f where f.player_id is not null), '[]'::jsonb)
  )
  where auth.uid() is not null;
$$;
revoke all on function public.jugadores_visibles() from public, anon;
grant execute on function public.jugadores_visibles() to authenticated;

-- Interruptor del Torneo de Reyes (reyes_evento no admite escrituras directas: solo root, por aquí).
-- El de cada torneo se cambia con un update normal (la política "root gestiona torneos" lo permite).
create or replace function public.admin_reyes_mostrar_en_jugadores(p_mostrar boolean)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  update reyes_evento set mostrar_en_jugadores = coalesce(p_mostrar, false), updated_at = now()
  where id = 1;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_reyes_mostrar_en_jugadores(boolean) from public, anon;
grant execute on function public.admin_reyes_mostrar_en_jugadores(boolean) to authenticated;
