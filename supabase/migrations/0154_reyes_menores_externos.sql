-- 0154: Torneo de Reyes: menores de 14 años como «Jugador externo» anónimo (requisito legal) — sobre la 0153.
--
-- Decisión del usuario: los participantes nacidos en 2013 o después que NO estén ya en `players` aparecen en
-- Reyes como filas anónimas, igual que el «Rival externo» de la primera liga (solo Elo, sin nombre ni perfil),
-- con sus resultados puntuando y pudiéndose fichar.
--   - reyes_jugadores.externo (bool) y rank_inicial (nº del ranking inicial de Chess-Results; es público y no
--     personal): la fila se llama «Jugador externo <nº>» y NO guarda nombre, FIDE ID, año de nacimiento ni player_id.
--     Sí guarda Elo (precio), club (para contar el equipo; no se muestra) y sexo (para el x2; M si no se conoce).
--   - La carga (admin_reyes_importar_jugadores) crea/actualiza esas filas por rank_inicial (idempotente). Sin nº
--     de ranking (lista pegada a mano) el menor se omite y se cuenta en "menores_sin_ranking".
--   - Los resultados de cada ronda se asocian a ellas por ese nº de ranking (lo hace el panel Admin).
--   - reyes_estado() oculta el club de los externos; admin_reyes_estado() devuelve externo y rank.
-- Impacto en datos: ninguno al aplicarla (dos columnas nuevas con valores por defecto). Idempotente.
-- Aplicar con `npx supabase db push` o pegándola en el SQL Editor.

alter table public.reyes_jugadores add column if not exists externo boolean not null default false;
alter table public.reyes_jugadores add column if not exists rank_inicial integer;
create unique index if not exists reyes_jugadores_externo_rank_idx
  on public.reyes_jugadores (rank_inicial) where externo;
alter table public.reyes_jugadores drop constraint if exists reyes_jugadores_externo_anonimo_check;
alter table public.reyes_jugadores add constraint reyes_jugadores_externo_anonimo_check
  check (not externo or (fide_id is null and player_id is null and rank_inicial is not null)) not valid;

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
  v_menores_sin_rank integer := 0;
  v_rank integer;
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
      v_rank := case when (r->>'rank') ~ '^[0-9]{1,5}$' then (r->>'rank')::integer else null end;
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
        -- Menor de 14 años en 2027 sin estar en el juego: NO se guarda su nombre, FIDE ID ni año. Solo una
        -- fila anónima «Jugador externo <nº>» (como el «Rival externo» de la primera liga): Elo, club (para
        -- contar el equipo), sexo (para el x2) y su número del ranking inicial, que es lo que permite
        -- asociarle los resultados de cada ronda sin saber quién es.
        if v_rank is null then
          v_menores_sin_rank := v_menores_sin_rank + 1;  -- sin nº de ranking no se puede seguir: se omite
          continue;
        end if;
        v_precio := public.calcular_valor_inicial(coalesce(v_elo, 0), null);
        select j.id into v_id from reyes_jugadores j where j.externo and j.rank_inicial = v_rank;
        if v_id is null then
          insert into reyes_jugadores (nombre, fide_id, elo, club, sexo, precio, player_id, titulo, externo, rank_inicial)
          values ('Jugador externo ' || v_rank, null, v_elo, v_club, coalesce(v_sexo, 'M'), v_precio, null, null, true, v_rank)
          on conflict do nothing;
        else
          update reyes_jugadores j set
            elo = coalesce(v_elo, j.elo), club = coalesce(v_club, j.club), sexo = coalesce(v_sexo, j.sexo),
            precio = case when j.precio_manual then j.precio else v_precio end
          where j.id = v_id;
        end if;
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
        select j.id into v_id from reyes_jugadores j where j.fide_id = v_fide and not j.externo;
      end if;
      if v_id is null then
        select j.id into v_id from reyes_jugadores j where lower(j.nombre) = lower(v_nombre) and not j.externo;
      end if;

      if v_id is null then
        insert into reyes_jugadores (nombre, fide_id, elo, club, sexo, precio, player_id, titulo, rank_inicial)
        values (v_nombre, v_fide, v_elo, v_club, coalesce(v_sexo, 'M'), v_precio, v_pid, v_titulo, v_rank)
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
          rank_inicial = coalesce(v_rank, j.rank_inicial),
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
                            'no_federados', v_nofed, 'menores_externos', v_menores, 'menores_sin_ranking', v_menores_sin_rank,
                            'errores', v_errores) || v_eq;
end;
$$;
revoke all on function public.admin_reyes_importar_jugadores(jsonb) from public, anon;
grant execute on function public.admin_reyes_importar_jugadores(jsonb) to authenticated;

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
        'id', j.id, 'nombre', j.nombre, 'fide_id', j.fide_id, 'elo', j.elo, 'club', j.club, 'externo', j.externo, 'rank', j.rank_inicial, 'titulo', j.titulo,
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
