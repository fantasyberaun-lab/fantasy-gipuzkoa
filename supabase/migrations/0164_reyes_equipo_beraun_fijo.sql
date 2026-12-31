-- 0164 · Torneo de Reyes: Beraun Bera siempre es un equipo, con todos sus jugadores.
--
-- Qué arregla (TODO ello solo cuenta mientras el evento está activo: reyes_evento.activo, o hay cuentas en
-- modo prueba en reyes_preview; con el evento apagado los equipos se calculan como antes):
--   1) Beraun Bera (organizador) tiene que salir como equipo (sin opción al premio) aunque tenga 15 o
--      menos jugadores. Hasta ahora, como el resto de clubs, solo existía si superaba equipo_min_jugadores
--      (más de 15): con 16 se salvaba por uno y bastaba una baja para que el equipo desapareciese.
--      reyes_clubs_equipo() ahora incluye siempre al club que contiene "beraun" (premio sigue en false,
--      lo decide reyes_recalcular_equipos()).
--   2) Hay jugadores de Beraun Bera que en Chess-Results aparecen sin club o con otro (p. ej. Suescun
--      Parra, Nenci Carolina: sin club). Cada carga de participantes pisa `club` con el de Chess-Results,
--      así que cambiarlo a mano no dura. Nueva columna reyes_jugadores.club_forzado: si tiene valor,
--      reyes_recalcular_equipos() (que se llama al final de cada carga) lo copia a `club` antes de asignar
--      equipos. Se rellena para los 8 jugadores que ha pasado el club; el resto ya trae el club bien.
--   3) Al ENCENDER el evento (activo pasa a true) se recalculan los equipos solos (trigger), para que
--      Beraun Bera y el club forzado se apliquen aunque la carga se hiciera con el evento apagado.
--      Con cuentas en modo prueba, usa "Recalcular equipos" del panel para verlo antes de encender.
--
-- Impacto en datos: añade una columna y rellena club_forzado en esos jugadores (si existen en la tabla; no
-- cambia nada por sí sola con el evento apagado). Si el evento está activo al aplicarla, recalcula equipos:
-- Suescun Parra pasa de "sin equipo" a Beraun Bera. No cambia plantillas guardadas, precios ni resultados.
-- Es segura de repetir. Aplicar con `supabase db push` o pegándola en el SQL Editor.

alter table public.reyes_jugadores add column if not exists club_forzado text;

-- ¿Evento activo (o con cuentas en modo prueba)? Las reglas de la 0164 solo se aplican entonces.
create or replace function public.reyes_evento_en_marcha()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select activo from reyes_evento where id = 1), false)
      or exists (select 1 from reyes_preview);
$$;
revoke all on function public.reyes_evento_en_marcha() from public, anon, authenticated;

-- Clubs que son equipo: los que superan el mínimo de inscritos y, con el evento en marcha, siempre
-- Beraun Bera (organizador).
create or replace function public.reyes_clubs_equipo()
returns table(k text, nombre text, n integer)
language sql
stable
security definer
set search_path = public
as $$
  select lower(regexp_replace(btrim(j.club), '\s+', ' ', 'g')),
         mode() within group (order by btrim(j.club)),
         count(*)::integer
  from reyes_jugadores j
  where j.inscrito and j.club is not null and btrim(j.club) <> ''
  group by 1
  having count(*) > (select e.equipo_min_jugadores from reyes_evento e where e.id = 1)
      or (public.reyes_evento_en_marcha()
          and lower(regexp_replace(btrim(j.club), '\s+', ' ', 'g')) like '%beraun%');
$$;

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

  -- Club impuesto a mano (0164, solo con el evento en marcha): gana al que venga de Chess-Results.
  if public.reyes_evento_en_marcha() then
    update reyes_jugadores
    set club = club_forzado
    where club_forzado is not null
      and club is distinct from club_forzado; -- pg_safeupdate (Supabase) exige WHERE
  end if;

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

-- Los 8 jugadores de Beraun Bera que hay que meter en su equipo (nombre tal y como sale en Chess-Results).
update reyes_jugadores
set club_forzado = 'Beraun Bera'
where lower(btrim(nombre)) in (
  'garcia arana, iker',
  'sierra gonzalez, paul',
  'suescun parra, nenci carolina',
  'tellechea castello, eduardo',
  'diaz gonzalez, miguel angel',
  'alonso eleno, diego',
  'etxeberria galarraga, aiert',
  'matas fernandez, oihan'
);

-- Al encender el evento se recalculan los equipos (aplica Beraun Bera y el club forzado).
create or replace function public.reyes_al_encender()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.reyes_recalcular_equipos();
  return new;
end;
$$;
revoke all on function public.reyes_al_encender() from public, anon, authenticated;

drop trigger if exists reyes_evento_encender on public.reyes_evento;
create trigger reyes_evento_encender
  after update of activo on public.reyes_evento
  for each row
  when (new.activo and not old.activo)
  execute function public.reyes_al_encender();

-- Recalcula ya (si el evento está en marcha aplica Beraun Bera y el club forzado; si no, queda como antes).
select public.reyes_recalcular_equipos();
