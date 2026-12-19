-- 0153: Torneo de Reyes: título FIDE, estrellas a mano, no federados y menores de 14 (requisito legal).
--
-- Cambios (todo idempotente; no se toca ninguna migración aplicada):
--   1) reyes_jugadores.titulo (GM, IM, FM, CM, WGM, WIM, WFM, WCM; null = sin título): se rellena al consultar
--      la ficha de la FIDE y el administrador lo puede editar a mano.
--   2) Estrellas ("jugadores a seguir") a mano: reyes_recalcular_equipos() deja de calcularlas (antes: los N de
--      mayor Elo). Se marcan con admin_reyes_jugador_editar(). Las que ya estuvieran marcadas se respetan.
--   3) Carga de participantes (admin_reyes_importar_jugadores) con las reglas nuevas:
--        - Si el jugador ya existe en `players` (FIDE ID o nombre exacto) se enlaza, como antes.
--        - Si NO existe y su año de nacimiento es 2013 o posterior (menor de 14 años en 2027), NO se guarda
--          en ninguna tabla (ni en players ni en reyes_*): no se registran menores sin permiso explícito. Solo
--          se cuenta ("menores_omitidos"). Es lo mismo que la primera liga hace con los rivales externos
--          («Rival externo»: solo Elo, sin nombre ni perfil).
--        - Si NO existe y tiene FIDE ID, año y sexo de la FIDE (adulto federado): se da de alta en `players`
--          (inactivo) como en la 0150.
--        - Resto (sin FIDE ID o la FIDE no da edad/sexo = no federados): viven SOLO en reyes_*, con player_id
--          null, sexo 'M' salvo que se indique, y precio calcular_valor_inicial(elo, año si lo hay).
--   4) admin_reyes_pendientes_fide(ids, todos): con todos=true devuelve todos los FIDE ID (para sacar títulos de los
--      ya cargados). Sustituye a la versión de un solo parámetro (se elimina esa firma: no guarda datos).
--   5) admin_reyes_jugador_editar(id, datos jsonb): título, estrella (+texto) y sexo de un jugador.
--   6) reyes_estado() y admin_reyes_estado() devuelven también el título.
-- Impacto en datos: ninguno al aplicarla (solo columna nueva). Para retirar de `players` lo ya cargado que no
-- debería estar usa scripts/reyes-limpieza-menores.sql (fuera de migraciones, lo ejecutas tú tras revisarlo).
-- Aplicar con `npx supabase db push` o pegándola en el SQL Editor.

alter table public.reyes_jugadores add column if not exists titulo text;
alter table public.reyes_jugadores drop constraint if exists reyes_jugadores_titulo_check;
alter table public.reyes_jugadores add constraint reyes_jugadores_titulo_check
  check (titulo is null or titulo in ('GM', 'IM', 'FM', 'CM', 'WGM', 'WIM', 'WFM', 'WCM'));

-- Equipos automáticos (sin estrellas) ---------------------------------------------------------------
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

  -- Las estrellas ya NO se calculan: las marca a mano el administrador (0153).

  select count(*) into v_equipos from public.reyes_clubs_equipo();
  return jsonb_build_object('equipos', v_equipos, 'minimo', v_min);
end;
$$;
revoke all on function public.reyes_recalcular_equipos() from public, anon, authenticated;

-- Editar un jugador a mano (título, estrella, sexo). Solo se cambian las claves presentes en p_datos:
--   {"titulo":"GM"|null, "destacado":true|false, "destacado_texto":"..."|null, "sexo":"M"|"F"}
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

  update reyes_jugadores j set
    titulo = case when p_datos ? 'titulo' then nullif(p_datos->>'titulo', '') else j.titulo end,
    destacado = case when p_datos ? 'destacado' then coalesce((p_datos->>'destacado')::boolean, false) else j.destacado end,
    destacado_texto = case when p_datos ? 'destacado_texto' then nullif(btrim(p_datos->>'destacado_texto'), '') else j.destacado_texto end,
    sexo = case when p_datos ? 'sexo' then p_datos->>'sexo' else j.sexo end
  where j.id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'mensaje', 'Jugador no encontrado.');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_reyes_jugador_editar(uuid, jsonb) from public, anon;
grant execute on function public.admin_reyes_jugador_editar(uuid, jsonb) to authenticated;

-- Qué FIDE ID hay que consultar a la FIDE ------------------------------------------------------------
drop function if exists public.admin_reyes_pendientes_fide(text[]);
create or replace function public.admin_reyes_pendientes_fide(p_ids text[], p_todos boolean default false)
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
        and (coalesce(p_todos, false) or not exists (
          select 1 from players p
          where p.fide_id = i and p.sexo is not null and p.anio_nacimiento is not null
        ))
    ) q), '[]'::jsonb));
end;
$$;
revoke all on function public.admin_reyes_pendientes_fide(text[], boolean) from public, anon;
grant execute on function public.admin_reyes_pendientes_fide(text[], boolean) to authenticated;

-- Carga de participantes con las reglas de no federados y menores -----------------------------------
-- p_jugadores: [{"nombre","fide_id","elo","club","sexo":"M"|"F"|null,"anio_nacimiento":2010|null,"titulo":"GM"|null}]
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
  v_titulo text;
  v_pid uuid;
  v_p players%rowtype;
  v_id uuid;
  v_nuevos integer := 0;
  v_act integer := 0;
  v_alta integer := 0;
  v_vinc integer := 0;
  v_nofed integer := 0;
  v_menores integer := 0;
  v_n integer;
  v_precio numeric;
  v_errores jsonb := '[]'::jsonb;
  v_eq jsonb;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  if p_jugadores is null or jsonb_typeof(p_jugadores) <> 'array' then
    return jsonb_build_object('ok', false, 'mensaje', 'Lista de jugadores no válida.');
  end if;

  for r in select value from jsonb_array_elements(p_jugadores) loop
    v_nombre := nullif(btrim(r->>'nombre'), '');
    if v_nombre is null then continue; end if;

    begin  -- un fallo en un jugador deshace solo a ese jugador
      v_fide := nullif(btrim(coalesce(r->>'fide_id', '')), '');
      if v_fide is not null and v_fide !~ '^[0-9]+$' then v_fide := null; end if;
      v_elo := case when (r->>'elo') ~ '^[0-9]{3,4}$' then (r->>'elo')::integer else null end;
      v_club := nullif(btrim(coalesce(r->>'club', '')), '');
      v_sexo := case when (r->>'sexo') in ('M', 'F') then r->>'sexo' else null end;
      v_anio := case when (r->>'anio_nacimiento') ~ '^(19|20)[0-9]{2}$'
                      and (r->>'anio_nacimiento')::integer <= extract(year from current_date)::integer
                     then (r->>'anio_nacimiento')::integer else null end;
      v_titulo := case when (r->>'titulo') in ('GM', 'IM', 'FM', 'CM', 'WGM', 'WIM', 'WFM', 'WCM') then r->>'titulo' else null end;

      -- Jugador del juego: por FIDE ID y, si no hay, por nombre exacto.
      v_pid := null;
      if v_fide is not null then
        select p.id into v_pid from players p where p.fide_id = v_fide limit 1;
      end if;
      if v_pid is null then
        select p.id into v_pid from players p
        where lower(btrim(p.nombre)) = lower(v_nombre) and (v_fide is null or p.fide_id is null) limit 1;
      end if;

      if v_pid is not null then
        -- Ya está en el juego (con su permiso): se enlaza y solo se rellena lo que falte.
        update players p set
          sexo = coalesce(p.sexo, v_sexo),
          anio_nacimiento = coalesce(p.anio_nacimiento, v_anio),
          edad = coalesce(p.edad, case when v_anio is not null then extract(year from current_date)::integer - v_anio end),
          fide_id = coalesce(p.fide_id, v_fide)
        where p.id = v_pid;
        v_vinc := v_vinc + 1;
        select * into v_p from players where id = v_pid;
        v_precio := v_p.valor_mercado;
        v_sexo := coalesce(v_p.sexo, v_sexo);
        if v_p.elo > 0 then v_elo := v_p.elo; end if;
      elsif v_anio is not null and v_anio >= 2013 then
        -- Menor de 14 años en 2027 sin estar en el juego: no se registra en ningún sitio.
        v_menores := v_menores + 1;
        continue;
      elsif v_fide is not null and v_anio is not null and v_sexo is not null then
        -- Adulto federado con datos de la FIDE: alta en players (inactivo), como en la 0150.
        insert into players (nombre, club, categoria, elo, fide_id, anio_nacimiento, edad, sexo, valor_mercado, activo)
        values (
          v_nombre, v_club, '3'::categoria, coalesce(v_elo, 0), v_fide, v_anio,
          extract(year from current_date)::integer - v_anio,
          v_sexo, public.calcular_valor_inicial(coalesce(v_elo, 0), v_anio), false
        )
        returning id into v_pid;
        v_alta := v_alta + 1;
        select * into v_p from players where id = v_pid;
        v_precio := v_p.valor_mercado;
      else
        -- No federado (sin FIDE ID o la FIDE no da edad/sexo): solo vive en reyes_*.
        v_pid := null;
        v_precio := public.calcular_valor_inicial(coalesce(v_elo, 0), v_anio);
        v_nofed := v_nofed + 1;
      end if;

      -- Jugador del evento.
      v_id := null;
      if v_pid is not null then
        select j.id into v_id from reyes_jugadores j where j.player_id = v_pid;
      end if;
      if v_id is null and v_fide is not null then
        select j.id into v_id from reyes_jugadores j where j.fide_id = v_fide;
      end if;
      if v_id is null then
        select j.id into v_id from reyes_jugadores j where lower(j.nombre) = lower(v_nombre);
      end if;

      if v_id is null then
        insert into reyes_jugadores (nombre, fide_id, elo, club, sexo, precio, player_id, titulo)
        values (v_nombre, v_fide, v_elo, v_club, coalesce(v_sexo, 'M'), v_precio, v_pid, v_titulo)
        on conflict do nothing;
        get diagnostics v_n = row_count;
        v_nuevos := v_nuevos + v_n;
      else
        update reyes_jugadores j set
          nombre = v_nombre,
          fide_id = coalesce(v_fide, j.fide_id),
          elo = coalesce(v_elo, j.elo),
          club = coalesce(v_club, j.club),
          sexo = case when v_pid is not null then coalesce(v_sexo, j.sexo) else j.sexo end,
          player_id = v_pid,
          titulo = coalesce(v_titulo, j.titulo),
          precio = case when j.precio_manual then j.precio else v_precio end
        where j.id = v_id;
        v_act := v_act + 1;
      end if;
    exception when others then
      if jsonb_array_length(v_errores) < 10 then
        v_errores := v_errores || jsonb_build_array(v_nombre || ': ' || sqlerrm);
      end if;
    end;
  end loop;

  v_eq := public.reyes_recalcular_equipos();
  return jsonb_build_object('ok', true, 'nuevos', v_nuevos, 'actualizados', v_act,
                            'altas_players', v_alta, 'vinculados', v_vinc,
                            'no_federados', v_nofed, 'menores_omitidos', v_menores,
                            'errores', v_errores) || v_eq;
end;
$$;
revoke all on function public.admin_reyes_importar_jugadores(jsonb) from public, anon;
grant execute on function public.admin_reyes_importar_jugadores(jsonb) to authenticated;

-- Estado para el cliente y para el panel (añaden el título) ---------------------------------------
create or replace function public.reyes_estado()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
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

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'nombre', x.nombre, 'elo', x.elo, 'sexo', x.sexo, 'club', x.club,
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

  select * into v_pl from reyes_plantillas where user_id = v_uid;
  v_mi := jsonb_build_object(
    'tiene', v_pl.user_id is not null,
    'equipo_id', v_pl.equipo_id,
    'capitan_id', v_pl.capitan_id,
    'jugadores', coalesce((select jsonb_agg(pj.jugador_id) from reyes_plantilla_jugadores pj
                            where pj.user_id = v_uid), '[]'::jsonb),
    'puntos', public.reyes_puntos_usuario(v_uid)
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
    'participantes', (select count(*) from reyes_plantillas),
    'equipos', v_eq,
    'jugadores', v_jug,
    'mi', v_mi
  );
end;
$$;
revoke all on function public.reyes_estado() from public, anon;
grant execute on function public.reyes_estado() to authenticated;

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
        'id', j.id, 'nombre', j.nombre, 'fide_id', j.fide_id, 'elo', j.elo, 'club', j.club, 'titulo', j.titulo,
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
