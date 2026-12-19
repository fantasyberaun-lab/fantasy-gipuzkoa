-- 0157: Clasificación de Reyes en la liga pública: solo quienes han hecho plantilla.
--
-- Desde 0156 la clasificación de Reyes de una liga enseña a todos sus miembros (los que no
-- tienen plantilla, con 0). En la liga pública son más de 100 y casi todos saldrían a 0, así
-- que allí solo salen los que han guardado plantilla en esa liga. En las privadas sigue igual:
-- salen todos los miembros.
--
-- Impacto en datos: ninguno; solo cambia una función de lectura (misma firma que 0156).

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
    select x.liga,
           coalesce((select l.tipo = 'publica' from leagues l where l.id = x.liga), false) as publica
    from (select coalesce(p_league_id, public.reyes_liga_por_defecto(auth.uid())) as liga) x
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
    -- En la pública, solo quien tiene plantilla; en las privadas, todos los miembros.
    where pl.user_id is not null or not ctx.publica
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
