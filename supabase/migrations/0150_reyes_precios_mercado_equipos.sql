-- 0150: Torneo de Reyes, precios del mercado normal, equipos automáticos y alta de participantes en
-- `players` (ajuste sobre 0148 y 0149, ya aplicadas en producción: NO se editan).
--
-- El evento sigue APAGADO: esta migración no toca `reyes_evento.activo` ni borra datos.
--
-- Qué cambia
--   1) Presupuesto 600 M (0149 ya lo puso; aquí se reafirma por si seguía en 100: no pisa si lo cambiaste). Máx. 6
--      jugadores, tope 14 y capitán x2 ya eran así. Todo sigue editable desde Admin > Reyes.
--   2) PRECIOS: ya no se usa la fórmula propia de 0148/0149 (reyes_calcular_precio y precio_base /
--      precio_coef / factor_mujer quedan SIN USO; no se borran ni se vuelven a tocar). El precio de un jugador de Reyes es
--      el precio de mercado normal del juego: `players.valor_mercado`. Un participante que no esté en
--      `players` se da de alta ahí con `calcular_valor_inicial(elo, anio_nacimiento)` (0010), igual
--      que cualquier jugador nuevo. Se copia a reyes_jugadores.precio al cargar los participantes o al
--      pulsar "Actualizar precios y sexo desde el mercado" (el valor de mercado varía a diario por
--      pg_cron: el precio del evento es una foto del momento en que se actualiza).
--   3) SEXO: se toma de `players.sexo`. Si el jugador es nuevo, se guarda el que da la ficha de la FIDE
--      (consulta explícita del administrador); sin dato queda 'M'. Se corrige en Admin > Jugadores.
--   4) EQUIPOS automáticos: se cuentan los participantes por club y son equipo los clubs con MÁS de
--      `equipo_min_jugadores` (por defecto 15, estricto: con 15 exactos no entra). Los clubs cuyo
--      nombre contiene "beraun" (organizador) son equipo pero no optan al premio. Las 'estrellas'
--      ("jugadores a seguir") son los `estrellas_n` (6) de mayor Elo.
--   5) ALTA EN `players` de los participantes que no estén (por FIDE ID, y por nombre si no hay ID):
--      activo = false, categoria '3' (no aplica al torneo real), valor_mercado inicial calculado.
--      NO salen en Mercado ni en plantillas iniciales (exigen activo y estar inscrito en un torneo,
--      0056). Sí aparecen en la pestaña Jugadores (consulta). El año de nacimiento se guarda solo en
--      `players.anio_nacimiento`, que ya está protegido (0031): menores de 20 años se ven como "sub20".
--
-- Impacto en datos existentes: añade columnas con valores por defecto a reyes_evento y player_id a
-- reyes_jugadores; no cambia filas existentes (salvo presupuesto 100 -> 600 si siguiera así). Los
-- precios de los jugadores ya cargados (con la escala de 0149) NO se tocan hasta que el administrador
-- pulse "Actualizar precios y sexo desde el mercado", que los enlaza con `players` por FIDE ID y los
-- sustituye por el precio de mercado (los jugadores DEMO sin FIDE ID quedan sin enlazar y con su precio).
-- Las funciones admin_reyes_importar_jugadores / admin_reyes_recalcular_precios / admin_reyes_estado se
-- sustituyen (create or replace). El resto de funciones de 0148 (marcar jugadoras, equipos manuales,
-- editar jugador) quedan en la base de datos pero la pantalla ya no las usa.
-- Aplicar con `npx supabase db push` o pegándola en el SQL Editor. Idempotente.

-- 1) Presupuesto y parámetros nuevos ----------------------------------------------------------------
alter table public.reyes_evento alter column presupuesto set default 600;
update public.reyes_evento set presupuesto = 600, updated_at = now() where id = 1 and presupuesto = 100;

alter table public.reyes_evento add column if not exists equipo_min_jugadores integer not null default 15
  check (equipo_min_jugadores between 1 and 500);
alter table public.reyes_evento add column if not exists estrellas_n integer not null default 6
  check (estrellas_n between 0 and 30);

-- 2) Enlace con el jugador del juego --------------------------------------------------------------
alter table public.reyes_jugadores add column if not exists player_id uuid
  references public.players (id) on delete set null;
create index if not exists reyes_jugadores_player_idx on public.reyes_jugadores (player_id);

-- 3) Equipos automáticos y estrellas ------------------------------------------------------------------
-- Interna (la llama la carga de participantes y el botón del administrador).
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

  create temp table if not exists _reyes_clubs (k text, nombre text, n integer) on commit drop;
  delete from _reyes_clubs;
  insert into _reyes_clubs (k, nombre, n)
  select lower(regexp_replace(btrim(j.club), '\s+', ' ', 'g')),
         mode() within group (order by btrim(j.club)),
         count(*)::integer
  from reyes_jugadores j
  where j.inscrito and j.club is not null and btrim(j.club) <> ''
  group by 1
  having count(*) > v_min;

  -- Equipos que cumplen (se crean o se actualizan por nombre).
  insert into reyes_equipos (nombre, premio)
  select c.nombre, c.k !~ 'beraun' from _reyes_clubs c
  on conflict (lower(nombre)) do update set premio = excluded.premio;

  -- Cada jugador, al equipo de su club (o sin equipo si su club no llega al mínimo).
  update reyes_jugadores j
  set equipo_id = (
    select q.id from _reyes_clubs c join reyes_equipos q on lower(q.nombre) = lower(c.nombre)
    where c.k = lower(regexp_replace(btrim(coalesce(j.club, '')), '\s+', ' ', 'g'))
  );

  -- Equipos que ya no cumplen: se borran salvo que alguna plantilla los use.
  delete from reyes_equipos q
  where not exists (select 1 from _reyes_clubs c where lower(c.nombre) = lower(q.nombre))
    and not exists (select 1 from reyes_plantillas p where p.equipo_id = q.id);

  -- Estrellas ("jugadores a seguir"): los de mayor Elo.
  update reyes_jugadores j set destacado = false where j.destacado;
  update reyes_jugadores j set destacado = true
  where j.id in (
    select x.id from reyes_jugadores x where x.inscrito and x.elo is not null
    order by x.elo desc, x.nombre limit v_estrellas
  );

  select count(*) into v_equipos from _reyes_clubs;
  return jsonb_build_object('equipos', v_equipos, 'minimo', v_min);
end;
$$;
revoke all on function public.reyes_recalcular_equipos() from public, anon, authenticated;

create or replace function public.admin_reyes_equipos_automaticos()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v jsonb;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  v := public.reyes_recalcular_equipos();
  return jsonb_build_object('ok', true) || v;
end;
$$;
revoke all on function public.admin_reyes_equipos_automaticos() from public, anon;
grant execute on function public.admin_reyes_equipos_automaticos() to authenticated;

-- 4) Precios y sexo desde el mercado normal ------------------------------------------------------------
create or replace function public.admin_reyes_recalcular_precios()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_n integer;
  v_sin integer;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  -- Enlaza por FIDE ID los que aún no tengan jugador del juego.
  update reyes_jugadores j set player_id = p.id
  from players p
  where j.player_id is null and j.fide_id is not null and p.fide_id = j.fide_id;

  update reyes_jugadores j set
    precio = p.valor_mercado,
    sexo = coalesce(p.sexo, j.sexo),
    elo = case when p.elo > 0 then p.elo else j.elo end
  from players p
  where j.player_id = p.id and not j.precio_manual;
  get diagnostics v_n = row_count;
  select count(*) into v_sin from reyes_jugadores where player_id is null;
  return jsonb_build_object('ok', true, 'actualizados', v_n, 'sin_vinculo', v_sin);
end;
$$;
revoke all on function public.admin_reyes_recalcular_precios() from public, anon;
grant execute on function public.admin_reyes_recalcular_precios() to authenticated;

-- 5) Qué FIDE ID hay que consultar a la FIDE (no están en `players` o les falta sexo / año) -------------
create or replace function public.admin_reyes_pendientes_fide(p_ids text[])
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  return jsonb_build_object('ok', true, 'pendientes', coalesce((
    select jsonb_agg(x) from (
      select distinct i as x from unnest(coalesce(p_ids, '{}')) i
      where i ~ '^[0-9]+$'
        and not exists (
          select 1 from players p
          where p.fide_id = i and p.sexo is not null and p.anio_nacimiento is not null
        )
    ) q), '[]'::jsonb));
end;
$$;
revoke all on function public.admin_reyes_pendientes_fide(text[]) from public, anon;
grant execute on function public.admin_reyes_pendientes_fide(text[]) to authenticated;

-- 6) Carga de participantes (reyes_jugadores + alta en players) -----------------------------------------
-- p_jugadores: [{"nombre","fide_id","elo","club","sexo":"M"|"F"|null,"anio_nacimiento":2010|null}]
-- Idempotente. Al terminar recalcula equipos y estrellas. Con jugador ya existente en `players` NO se
-- toca su valor de mercado; solo se rellenan los datos que le falten (sexo, año de nacimiento, FIDE ID).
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
  v_n integer;
  v_vinc integer := 0;
  v_eq jsonb;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  if p_jugadores is null or jsonb_typeof(p_jugadores) <> 'array' then
    return jsonb_build_object('ok', false, 'mensaje', 'Lista de jugadores no válida.');
  end if;

  for r in select * from jsonb_array_elements(p_jugadores) loop
    v_nombre := nullif(btrim(r->>'nombre'), '');
    if v_nombre is null then continue; end if;
    v_fide := nullif(btrim(coalesce(r->>'fide_id', '')), '');
    if v_fide is not null and v_fide !~ '^[0-9]+$' then v_fide := null; end if;
    v_elo := case when (r->>'elo') ~ '^[0-9]{3,4}$' then (r->>'elo')::integer else null end;
    v_club := nullif(btrim(coalesce(r->>'club', '')), '');
    v_sexo := case when r->>'sexo' in ('M', 'F') then r->>'sexo' else null end;
    v_anio := case when (r->>'anio_nacimiento') ~ '^(19|20)[0-9]{2}$' then (r->>'anio_nacimiento')::integer else null end;

    -- Jugador del juego: por FIDE ID y, si no hay, por nombre exacto.
    v_pid := null;
    if v_fide is not null then
      select id into v_pid from players where fide_id = v_fide limit 1;
    end if;
    if v_pid is null then
      select id into v_pid from players
      where lower(btrim(nombre)) = lower(v_nombre) and (v_fide is null or fide_id is null) limit 1;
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
      update players set
        sexo = coalesce(sexo, v_sexo),
        anio_nacimiento = coalesce(anio_nacimiento, v_anio),
        edad = coalesce(edad, case when v_anio is not null then extract(year from current_date)::integer - v_anio end),
        fide_id = coalesce(fide_id, v_fide)
      where id = v_pid;
      v_vinc := v_vinc + 1;
    end if;
    select * into v_p from players where id = v_pid;

    -- Jugador del evento.
    v_id := null;
    select id into v_id from reyes_jugadores where player_id = v_pid;
    if v_id is null and v_fide is not null then
      select id into v_id from reyes_jugadores where fide_id = v_fide;
    end if;
    if v_id is null then
      select id into v_id from reyes_jugadores where lower(nombre) = lower(v_nombre);
    end if;

    if v_id is null then
      insert into reyes_jugadores (nombre, fide_id, elo, club, sexo, precio, player_id)
      values (v_nombre, v_fide, case when v_p.elo > 0 then v_p.elo else v_elo end, v_club,
              coalesce(v_p.sexo, 'M'), v_p.valor_mercado, v_pid)
      on conflict do nothing; -- dos participantes con el mismo nombre: el segundo se ignora
      get diagnostics v_n = row_count;
      v_nuevos := v_nuevos + v_n;
    else
      update reyes_jugadores set
        nombre = v_nombre,
        fide_id = coalesce(v_fide, fide_id),
        elo = case when v_p.elo > 0 then v_p.elo else coalesce(v_elo, elo) end,
        club = coalesce(v_club, club),
        sexo = coalesce(v_p.sexo, sexo),
        player_id = v_pid,
        precio = case when precio_manual then precio else v_p.valor_mercado end
      where id = v_id;
      v_act := v_act + 1;
    end if;
  end loop;

  v_eq := public.reyes_recalcular_equipos();
  return jsonb_build_object('ok', true, 'nuevos', v_nuevos, 'actualizados', v_act,
                            'altas_players', v_alta, 'vinculados', v_vinc) || v_eq;
end;
$$;
revoke all on function public.admin_reyes_importar_jugadores(jsonb) from public, anon;
grant execute on function public.admin_reyes_importar_jugadores(jsonb) to authenticated;

-- 7) Ajustes (sin los parámetros de la fórmula de precio, que ya no se usa) --------------------------------
create or replace function public.admin_reyes_ajustes_evento(
  p_activo boolean default null,
  p_presupuesto numeric default null,
  p_max_jugadores integer default null,
  p_tope_jugador numeric default null,
  p_capitan_mult numeric default null,
  p_cierre timestamptz default null,
  p_rondas integer default null,
  p_equipo_min_jugadores integer default null,
  p_estrellas_n integer default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  update reyes_evento set
    activo = coalesce(p_activo, activo),
    presupuesto = coalesce(p_presupuesto, presupuesto),
    max_jugadores = coalesce(p_max_jugadores, max_jugadores),
    tope_jugador = coalesce(p_tope_jugador, tope_jugador),
    capitan_mult = coalesce(p_capitan_mult, capitan_mult),
    cierre = coalesce(p_cierre, cierre),
    rondas = coalesce(p_rondas, rondas),
    equipo_min_jugadores = coalesce(p_equipo_min_jugadores, equipo_min_jugadores),
    estrellas_n = coalesce(p_estrellas_n, estrellas_n),
    updated_at = now()
  where id = 1;
  return jsonb_build_object('ok', true);
exception when check_violation then
  return jsonb_build_object('ok', false, 'mensaje', 'Algún valor está fuera de rango.');
end;
$$;
revoke all on function public.admin_reyes_ajustes_evento(boolean, numeric, integer, numeric, numeric, timestamptz, integer, integer, integer) from public, anon;
grant execute on function public.admin_reyes_ajustes_evento(boolean, numeric, integer, numeric, numeric, timestamptz, integer, integer, integer) to authenticated;

-- 8) Estado para el panel (añade el enlace con players y si sus datos de la FIDE están completos) ---------------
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
        'jugadores', (select count(*) from reyes_jugadores j where j.equipo_id = q.id)
      ) order by q.nombre), '[]'::jsonb) from reyes_equipos q),
    'jugadores', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', j.id, 'nombre', j.nombre, 'fide_id', j.fide_id, 'elo', j.elo, 'club', j.club,
        'sexo', j.sexo, 'equipo_id', j.equipo_id, 'inscrito', j.inscrito,
        'destacado', j.destacado, 'destacado_texto', j.destacado_texto,
        'precio', j.precio, 'precio_manual', j.precio_manual,
        'player_id', j.player_id,
        'sexo_conocido', coalesce(p.sexo is not null, false),
        'anio_conocido', coalesce(p.anio_nacimiento is not null, false),
        'rondas', (select coalesce(jsonb_object_agg(r.ronda::text, r.resultado), '{}'::jsonb)
                     from reyes_resultados r where r.jugador_id = j.id)
      ) order by j.elo desc nulls last, j.nombre), '[]'::jsonb)
      from reyes_jugadores j left join players p on p.id = j.player_id),
    'plantillas', (select count(*) from reyes_plantillas),
    'en_prueba', (select count(*) from reyes_preview)
  );
end;
$$;
revoke all on function public.admin_reyes_estado() from public, anon;
grant execute on function public.admin_reyes_estado() to authenticated;

-- RECORDATORIO (todo a mano desde Admin > Reyes; el evento sigue apagado):
--   1. Aplicar esta migración. 2. Cargar participantes (lee Chess-Results, consulta la FIDE y da de alta).
--   3. Revisar equipos, estrellas, precios y sexo (corrige en Admin > Jugadores y pulsa "Actualizar precios").
--   4. Probar con modo prueba, borrar datos DEMO y encender.
