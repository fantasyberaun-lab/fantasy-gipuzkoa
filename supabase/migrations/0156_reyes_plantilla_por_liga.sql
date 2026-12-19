-- 0156: Torneo de Reyes por liga: una plantilla por liga y clasificación de cada liga.
--
-- Hasta ahora (0148) el fantasy de Reyes era uno por usuario: una sola plantilla, y una sola
-- clasificación con todos los participantes de la app. Mientras el evento está activo,
-- "Clasificación > Actual" enseña esa clasificación, así que en una liga privada salía la general.
--
-- Ahora:
--   * Plantilla por (usuario, liga): cada manager puede tener una plantilla distinta en cada
--     liga en la que juega (la pública y cada privada). Solo puede guardarla en ligas en las
--     que tiene equipo.
--   * Clasificación de la liga activa: salen TODOS los miembros de esa liga; los que no han
--     hecho plantilla, con 0 puntos y marcados como "sin plantilla" (tiene_plantilla = false).
--     Solo la pueden ver los miembros de la liga (o root).
--   * Ver la plantilla de otro (tras el cierre): la de esa liga, y solo si eres de ella.
--
-- Datos existentes: las plantillas ya guardadas (5, ninguna ronda jugada) pasan a la liga
-- pública de su dueño (o, si no tiene, a su primera liga). En las privadas empiezan vacías.
--
-- Todas las funciones reciben la liga como parámetro opcional (p_league_id default null). Sin
-- él usan la liga por defecto del usuario (su pública), así que el frontend ya desplegado, que
-- llama sin liga, sigue funcionando (siempre sobre la pública) hasta que se publique el nuevo.
--
-- Requiere 0155 (historico_*). Aplicar con `supabase db push` o en el SQL Editor.

-- 1) Helpers ------------------------------------------------------------------------------------

-- Liga por defecto de un usuario: su liga pública; si no tiene, la primera en la que entró.
create or replace function public.reyes_liga_por_defecto(p_uid uuid)
returns uuid
language sql
stable
security definer set search_path = public
as $$
  select ft.league_id
  from fantasy_teams ft
  join leagues l on l.id = ft.league_id
  where ft.owner_id = p_uid
  order by (l.tipo = 'publica') desc, ft.created_at
  limit 1;
$$;
revoke all on function public.reyes_liga_por_defecto(uuid) from public, anon;
grant execute on function public.reyes_liga_por_defecto(uuid) to authenticated;

-- ¿Tiene ese usuario equipo en esa liga?
create or replace function public.reyes_es_de_liga(p_uid uuid, p_league_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select p_uid is not null and p_league_id is not null and exists (
    select 1 from fantasy_teams ft where ft.owner_id = p_uid and ft.league_id = p_league_id);
$$;
revoke all on function public.reyes_es_de_liga(uuid, uuid) from public, anon;
grant execute on function public.reyes_es_de_liga(uuid, uuid) to authenticated;

-- 2) Tablas: la plantilla pasa a ser por (usuario, liga) -----------------------------------------

alter table public.reyes_plantilla_jugadores drop constraint if exists reyes_plantilla_jugadores_user_id_fkey;
alter table public.reyes_plantilla_jugadores drop constraint if exists reyes_plantilla_jugadores_pkey;
alter table public.reyes_plantillas drop constraint if exists reyes_plantillas_pkey;

alter table public.reyes_plantillas
  add column if not exists league_id uuid references public.leagues (id) on delete cascade;
alter table public.reyes_plantilla_jugadores add column if not exists league_id uuid;

-- Las existentes, a la liga por defecto de su dueño. (WHERE explícito: pg_safeupdate.)
update public.reyes_plantillas pl
set league_id = public.reyes_liga_por_defecto(pl.user_id)
where pl.league_id is null;
delete from public.reyes_plantillas where league_id is null; -- usuario sin ninguna liga

update public.reyes_plantilla_jugadores pj
set league_id = pl.league_id
from public.reyes_plantillas pl
where pl.user_id = pj.user_id and pj.league_id is null;
delete from public.reyes_plantilla_jugadores where league_id is null;

alter table public.reyes_plantillas alter column league_id set not null;
alter table public.reyes_plantilla_jugadores alter column league_id set not null;

alter table public.reyes_plantillas add primary key (user_id, league_id);
alter table public.reyes_plantilla_jugadores add primary key (user_id, league_id, jugador_id);
alter table public.reyes_plantilla_jugadores
  add constraint reyes_plantilla_jugadores_plantilla_fkey
  foreign key (user_id, league_id) references public.reyes_plantillas (user_id, league_id) on delete cascade;
create index if not exists reyes_plantillas_league_idx on public.reyes_plantillas (league_id);

-- Las políticas de lectura (cada uno las suyas, o root) siguen valiendo: van por user_id.

-- 3) Funciones: firmas nuevas (con liga). Se borran las anteriores. ---------------------------------

drop function if exists public.reyes_puntos_usuario(uuid);
drop function if exists public.reyes_puntos_reales_usuario(uuid);
drop function if exists public.reyes_estado();
drop function if exists public.guardar_plantilla_reyes(uuid, uuid[], uuid);
drop function if exists public.reyes_ver_plantilla(uuid);
drop function if exists public.reyes_clasificacion();
drop function if exists public.reyes_clasificacion(uuid); -- por si se aplicó una versión previa

create or replace function public.reyes_puntos_usuario(p_user uuid, p_league_id uuid)
returns numeric
language sql
stable
security definer set search_path = public
as $$
  select coalesce(sum(public.reyes_puntos_fantasy(b.base, j.sexo, j.id = pl.capitan_id)), 0)
  from reyes_plantillas pl
  join reyes_plantilla_jugadores pj on pj.user_id = pl.user_id and pj.league_id = pl.league_id
  join reyes_jugadores j on j.id = pj.jugador_id
  left join lateral (select coalesce(sum(r.resultado), 0) as base
                     from reyes_resultados r where r.jugador_id = j.id) b on true
  where pl.user_id = p_user and pl.league_id = p_league_id;
$$;
revoke all on function public.reyes_puntos_usuario(uuid, uuid) from public, anon;
grant execute on function public.reyes_puntos_usuario(uuid, uuid) to authenticated;

create or replace function public.reyes_puntos_reales_usuario(p_user uuid, p_league_id uuid)
returns numeric
language sql
stable
security definer set search_path = public
as $$
  select coalesce(sum(r.resultado), 0)
  from reyes_plantilla_jugadores pj
  join reyes_resultados r on r.jugador_id = pj.jugador_id
  where pj.user_id = p_user and pj.league_id = p_league_id;
$$;
revoke all on function public.reyes_puntos_reales_usuario(uuid, uuid) from public, anon;
grant execute on function public.reyes_puntos_reales_usuario(uuid, uuid) to authenticated;

-- Estado del evento + mi plantilla EN ESA LIGA.
create or replace function public.reyes_estado(p_league_id uuid default null)
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_liga uuid;
  v_e reyes_evento%rowtype;
  v_pl reyes_plantillas%rowtype;
  v_jug jsonb;
  v_eq jsonb;
  v_mi jsonb;
begin
  if v_uid is null then return null; end if;
  select * into v_e from reyes_evento where id = 1;
  if not found or not public.reyes_activo_para(v_uid) then
    return jsonb_build_object('activo', false);
  end if;
  v_liga := coalesce(p_league_id, public.reyes_liga_por_defecto(v_uid));

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'nombre', x.nombre, 'elo', x.elo, 'sexo', x.sexo, 'club', case when x.externo then null else x.club end, 'externo', x.externo, 'rank', x.rank_inicial,
      'equipo_id', x.equipo_id, 'precio', x.precio,
      'titulo', x.titulo, 'destacado', x.destacado, 'destacado_texto', x.destacado_texto,
      'rondas', x.rondas,
      'base', x.base,
      'puntos', public.reyes_puntos_fantasy(x.base, x.sexo, false)
    ) order by x.elo desc nulls last, x.nombre), '[]'::jsonb)
  into v_jug
  from (
    select j.*,
           coalesce((select sum(r.resultado) from reyes_resultados r where r.jugador_id = j.id), 0) as base,
           (select coalesce(jsonb_object_agg(r.ronda::text, r.resultado), '{}'::jsonb)
              from reyes_resultados r where r.jugador_id = j.id) as rondas
    from reyes_jugadores j
    where j.inscrito
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'nombre', q.nombre, 'premio', q.premio,
      'jugadores', (select count(*) from reyes_jugadores j where j.equipo_id = q.id and j.inscrito)
    ) order by q.nombre), '[]'::jsonb)
  into v_eq
  from reyes_equipos q;

  select * into v_pl from reyes_plantillas where user_id = v_uid and league_id = v_liga;
  v_mi := jsonb_build_object(
    'tiene', v_pl.user_id is not null,
    'equipo_id', v_pl.equipo_id,
    'capitan_id', v_pl.capitan_id,
    'jugadores', coalesce((select jsonb_agg(pj.jugador_id) from reyes_plantilla_jugadores pj
                            where pj.user_id = v_uid and pj.league_id = v_liga), '[]'::jsonb),
    'puntos', public.reyes_puntos_usuario(v_uid, v_liga)
  );

  return jsonb_build_object(
    'activo', true,
    'nombre', v_e.nombre,
    'ahora', now(),
    'cierre', v_e.cierre,
    'cerrada', now() >= v_e.cierre,
    'presupuesto', v_e.presupuesto,
    'max_jugadores', v_e.max_jugadores,
    'tope_jugador', v_e.tope_jugador,
    'capitan_mult', v_e.capitan_mult,
    'rondas', v_e.rondas,
    'rondas_jugadas', (select coalesce(max(r.ronda), 0) from reyes_resultados r),
    'liga_id', v_liga,
    'participantes', (select count(*) from reyes_plantillas where league_id = v_liga),
    'equipos', v_eq,
    'jugadores', v_jug,
    'mi', v_mi
  );
end;
$$;
revoke all on function public.reyes_estado(uuid) from public, anon;
grant execute on function public.reyes_estado(uuid) to authenticated;

-- Guardar mi plantilla EN ESA LIGA (mismas validaciones que 0148 + ser de la liga).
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
         count(*) filter (where j.equipo_id is not null and j.equipo_id is distinct from p_equipo)
  into v_validos, v_coste, v_fuera
  from reyes_jugadores j
  where j.id = any (v_ids) and j.inscrito;

  if v_validos <> v_n then
    return jsonb_build_object('ok', false, 'mensaje', 'Algún jugador ya no se puede fichar.');
  end if;
  if v_fuera > 0 then
    return jsonb_build_object('ok', false, 'mensaje',
      'Solo puedes fichar jugadores del equipo elegido o jugadores sin equipo.');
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

-- Ver la plantilla de un manager EN ESA LIGA (la ajena, tras el cierre y si eres de la liga).
create or replace function public.reyes_ver_plantilla(p_user uuid, p_league_id uuid default null)
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_e reyes_evento%rowtype;
  v_pl reyes_plantillas%rowtype;
  v_liga uuid;
begin
  if auth.uid() is null or not public.reyes_activo_para(auth.uid()) then return null; end if;
  v_liga := coalesce(p_league_id, public.reyes_liga_por_defecto(auth.uid()));
  select * into v_e from reyes_evento where id = 1;
  if p_user <> auth.uid() and not public.es_root() then
    if not public.reyes_es_de_liga(auth.uid(), v_liga) then
      return jsonb_build_object('ok', false, 'mensaje', 'No disponible.');
    end if;
    if now() < v_e.cierre then
      return jsonb_build_object('ok', false, 'mensaje', 'Las plantillas se verán cuando se cierren.');
    end if;
  end if;
  select * into v_pl from reyes_plantillas where user_id = p_user and league_id = v_liga;
  if not found then return jsonb_build_object('ok', true, 'jugadores', '[]'::jsonb); end if;
  return jsonb_build_object(
    'ok', true,
    'equipo', (select q.nombre from reyes_equipos q where q.id = v_pl.equipo_id),
    'capitan_id', v_pl.capitan_id,
    'jugadores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', j.id, 'nombre', j.nombre, 'elo', j.elo, 'sexo', j.sexo,
               'base', b.base,
               'puntos', public.reyes_puntos_fantasy(b.base, j.sexo, j.id = v_pl.capitan_id)
             ) order by j.elo desc nulls last, j.nombre)
      from reyes_plantilla_jugadores pj
      join reyes_jugadores j on j.id = pj.jugador_id
      left join lateral (select coalesce(sum(r.resultado), 0) as base
                         from reyes_resultados r where r.jugador_id = j.id) b on true
      where pj.user_id = p_user and pj.league_id = v_liga), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.reyes_ver_plantilla(uuid, uuid) from public, anon;
grant execute on function public.reyes_ver_plantilla(uuid, uuid) to authenticated;

-- Clasificación de la liga: TODOS sus miembros; sin plantilla, con 0 y tiene_plantilla = false.
create or replace function public.reyes_clasificacion(p_league_id uuid default null)
returns table (
  posicion integer, nombre_manager text, equipo_nombre text, puntos numeric,
  puntos_reales numeric, jugadores integer, es_yo boolean, user_id uuid, tiene_plantilla boolean
)
language sql
stable
security definer set search_path = public
as $$
  with ctx as (
    select coalesce(p_league_id, public.reyes_liga_por_defecto(auth.uid())) as liga
  ),
  base as (
    select ft.owner_id as user_id,
           pl.user_id is not null as tiene,
           public.reyes_puntos_usuario(ft.owner_id, ctx.liga) as puntos,
           public.reyes_puntos_reales_usuario(ft.owner_id, ctx.liga) as reales,
           (select count(*)::integer from reyes_plantilla_jugadores pj
             where pj.user_id = ft.owner_id and pj.league_id = ctx.liga) as n,
           pl.equipo_id
    from ctx
    join fantasy_teams ft on ft.league_id = ctx.liga
    left join reyes_plantillas pl on pl.user_id = ft.owner_id and pl.league_id = ctx.liga
  )
  select (rank() over (order by b.puntos desc, b.reales desc))::integer,
         pr.nombre,
         q.nombre,
         b.puntos, b.reales, b.n,
         b.user_id = auth.uid(),
         b.user_id,
         b.tiene
  from base b
  cross join ctx
  join profiles pr on pr.id = b.user_id
  left join reyes_equipos q on q.id = b.equipo_id
  where public.reyes_activo_para(auth.uid())
    and (public.es_root() or public.reyes_es_de_liga(auth.uid(), ctx.liga))
  order by 1, b.tiene desc, pr.nombre;
$$;
revoke all on function public.reyes_clasificacion(uuid) from public, anon;
grant execute on function public.reyes_clasificacion(uuid) to authenticated;
