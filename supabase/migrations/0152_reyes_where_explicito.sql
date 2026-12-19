-- 0152: Torneo de Reyes, WHERE explícito en reyes_recalcular_equipos (corrige 0150/0151, ya aplicadas).
--
-- Síntoma: "Cargar jugadores" en Admin > Reyes fallaba con "UPDATE requires a WHERE clause". Supabase
-- activa la extensión pg_safeupdate, que rechaza cualquier UPDATE/DELETE sin WHERE. Revisadas todas las
-- sentencias de 0148-0151: la única sin WHERE en una función viva era el
--   update reyes_jugadores j set equipo_id = (...)
-- de reyes_recalcular_equipos (el `delete from _reyes_clubs` de la versión de 0150 también lo estaba, pero
-- esa tabla temporal ya no existe en esta versión). Aquí se vuelve a crear con `where j.id is not null`.
--
-- Es `create or replace` y no cambia esquema ni datos: idempotente. Incluye de nuevo reyes_clubs_equipo()
-- (misma definición que en 0151) para que funcione aunque 0151 no se hubiera aplicado; aun así conviene
-- tener aplicada la 0151 (carga robusta por jugador). Aplicar con `npx supabase db push` o en el SQL Editor.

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
  )
  where j.id is not null; -- pg_safeupdate (Supabase) rechaza UPDATE/DELETE sin WHERE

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
