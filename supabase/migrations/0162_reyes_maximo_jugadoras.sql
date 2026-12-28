-- 0162: Torneo de Reyes: como máximo 2 jugadoras por plantilla.
--
-- Las jugadoras puntúan doble (0148) y cuestan su valor de mercado normal, que depende del Elo:
-- salen mucho más rentables que un jugador de Elo alto y la plantilla óptima era llevar todas las
-- posibles. El máximo queda en reyes_evento.max_jugadoras (2), editable desde Admin > Reyes.
-- El capitán no cambia (una capitana sigue multiplicando x4, con el tope por jugador).
--
-- Datos existentes: no se borra ni se cambia ninguna plantilla. Las ya guardadas con más de 2
-- jugadoras siguen como están hasta que su dueño las guarde de nuevo (la app les avisa); el
-- límite se comprueba al guardar.
--
-- Requiere 0156. Aplicar con `supabase db push` o en el SQL Editor, ANTES del cierre de plantillas.

alter table public.reyes_evento
  add column if not exists max_jugadoras integer not null default 2 check (max_jugadoras >= 0);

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
    'max_jugadoras', v_e.max_jugadoras,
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

-- Guardar mi plantilla EN ESA LIGA (validaciones de 0156 + máximo de jugadoras).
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
  v_jugadoras integer;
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
         count(*) filter (where j.equipo_id is not null and j.equipo_id is distinct from p_equipo),
         count(*) filter (where j.sexo = 'F')
  into v_validos, v_coste, v_fuera, v_jugadoras
  from reyes_jugadores j
  where j.id = any (v_ids) and j.inscrito;

  if v_validos <> v_n then
    return jsonb_build_object('ok', false, 'mensaje', 'Algún jugador ya no se puede fichar.');
  end if;
  if v_fuera > 0 then
    return jsonb_build_object('ok', false, 'mensaje',
      'Solo puedes fichar jugadores del equipo elegido o jugadores sin equipo.');
  end if;
  if v_jugadoras > v_e.max_jugadoras then
    return jsonb_build_object('ok', false, 'mensaje',
      format('Máximo %s jugadoras por plantilla.', v_e.max_jugadoras));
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

-- Ver (sin argumento) o cambiar el máximo de jugadoras. Solo root.
create or replace function public.admin_reyes_max_jugadoras(p_max integer default null)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_max integer;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo administradores.');
  end if;
  if p_max < 0 then
    return jsonb_build_object('ok', false, 'mensaje', 'El máximo no puede ser negativo.');
  end if;
  update reyes_evento set max_jugadoras = coalesce(p_max, max_jugadoras) where id = 1
  returning max_jugadoras into v_max;
  return jsonb_build_object('ok', true, 'max_jugadoras', v_max);
end;
$$;
revoke all on function public.admin_reyes_max_jugadoras(integer) from public, anon;
grant execute on function public.admin_reyes_max_jugadoras(integer) to authenticated;
