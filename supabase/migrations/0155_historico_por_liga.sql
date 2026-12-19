-- 0155: Histórico de clasificaciones separado por liga.
--
-- Hasta ahora el selector "Histórico" (0141/0144) enseñaba todas las clasificaciones
-- archivadas en las que había participado el usuario, más el Mundial, sin mirar en qué liga
-- estaba. Así, desde una liga privada se veía la "Primera liga" de la Liga Pública.
--
-- Ahora las dos funciones reciben la liga activa (p_league_id):
--   * Liga privada: solo las clasificaciones archivadas de ESA liga. Ni las de las ligas
--     públicas ni el Mundial (que es un evento de la pública).
--   * Liga pública (o sin liga, p_league_id null): como antes, pero solo archivos de ligas
--     públicas (o sin liga), y el Mundial.
-- Se mantienen las reglas de visibilidad de siempre (visible_solo_para, participación, root).
--
-- El parámetro es opcional (default null) para que la versión del frontend ya desplegada,
-- que llama sin él, siga funcionando igual mientras se publica la nueva.
-- El detalle del Mundial no se filtra por liga: "Actual" lo usa durante el evento (modo Match)
-- en todas las ligas. Solo deja de ofrecerse en la lista de las privadas.
--
-- Impacto en datos: ninguno; solo cambian dos funciones de lectura.

-- ¿El contexto es "público"? Sin liga, o liga de tipo pública.
create or replace function public.historico_contexto_publico(p_league_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select p_league_id is null
      or coalesce((select l.tipo = 'publica' from leagues l where l.id = p_league_id), false);
$$;
revoke all on function public.historico_contexto_publico(uuid) from public, anon;
grant execute on function public.historico_contexto_publico(uuid) to authenticated;

-- ¿Puede este usuario ver ese archivo desde la liga activa?
create or replace function public.historico_archivo_visible(p_archivo_id uuid, p_league_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1
    from clasificacion_archivos a
    left join leagues l on l.id = a.league_id
    where a.id = p_archivo_id
      and auth.uid() is not null
      -- Reglas de siempre (0143/0144).
      and (
        a.visible_solo_para = auth.uid()
        or (a.visible_solo_para is null
            and (public.es_root()
                 or exists (select 1 from clasificacion_archivo_filas f
                             where f.archivo_id = a.id and f.user_id = auth.uid())))
      )
      -- Separación por liga.
      and (
        case
          when public.historico_contexto_publico(p_league_id)
            then a.league_id is null or l.tipo = 'publica'
          else a.league_id = p_league_id
        end
      )
  );
$$;
revoke all on function public.historico_archivo_visible(uuid, uuid) from public, anon;
grant execute on function public.historico_archivo_visible(uuid, uuid) to authenticated;

-- Las firmas cambian (parámetro nuevo): hay que borrar las anteriores para que la llamada
-- sin argumentos no sea ambigua.
drop function if exists public.historico_clasificaciones();
drop function if exists public.historico_clasificacion(text);

create or replace function public.historico_clasificaciones(p_league_id uuid default null)
returns table (id text, nombre text, tipo text, fecha timestamptz)
language sql
stable
security definer set search_path = public
as $$
  select a.id::text, a.nombre, 'liga'::text, a.archivada_en
  from clasificacion_archivos a
  where public.historico_archivo_visible(a.id, p_league_id)
  union all
  select 'mundial', e.nombre, 'mundial', coalesce(e.cerrado_en, e.iniciado_en, e.updated_at)
  from mundial_evento e
  where auth.uid() is not null
    and public.historico_contexto_publico(p_league_id)
    and e.cerrado_en is not null and not e.activo and not public.mundial_en_prueba(auth.uid())
  order by 4 desc;
$$;
revoke all on function public.historico_clasificaciones(uuid) from public, anon;
grant execute on function public.historico_clasificaciones(uuid) to authenticated;

create or replace function public.historico_clasificacion(p_id text, p_league_id uuid default null)
returns table (
  posicion integer, nombre_equipo text, nombre_manager text, puntos integer,
  aciertos integer, jugadas integer, es_yo boolean
)
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_uuid uuid;
begin
  if auth.uid() is null then return; end if;

  if p_id = 'mundial' then
    if not (public.mundial_en_prueba(auth.uid()) or exists (
          select 1 from mundial_evento e where e.activo or e.cerrado_en is not null)) then
      return;
    end if;
    return query
      select c.posicion, null::text, c.nombre_manager, c.puntos, c.aciertos, c.jugadas, c.es_yo
      from public.mundial_clasificacion() c;
    return;
  end if;

  begin
    v_uuid := p_id::uuid;
  exception when others then
    return;
  end;

  if not public.historico_archivo_visible(v_uuid, p_league_id) then
    return;
  end if;

  return query
    select f.posicion, f.nombre_equipo, f.nombre_manager, f.puntos, null::integer, null::integer,
           f.user_id = auth.uid()
    from clasificacion_archivo_filas f
    where f.archivo_id = v_uuid
    order by f.posicion;
end;
$$;
revoke all on function public.historico_clasificacion(text, uuid) from public, anon;
grant execute on function public.historico_clasificacion(text, uuid) to authenticated;
