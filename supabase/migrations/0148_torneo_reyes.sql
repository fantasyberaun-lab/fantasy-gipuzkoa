-- 0148: evento "Torneo de Reyes" (V Open Activo de Reyes Beraun Bera, sábado 2 de enero de 2027).
--
-- Evento temporal, APAGADO por defecto y reversible. Aplicar esta migración NO enciende nada:
-- crea tablas y funciones y deja una fila de ajustes con activo = false.
--
-- A diferencia del Mundial, este evento NO toca saldos, plantillas, mercado ni ninguna tabla del
-- juego normal. Es un minijuego aparte (pestaña "Reyes") con su propio presupuesto.
--
-- Mecánica
--   * Con un presupuesto (reyes_evento.presupuesto) eliges UN equipo del torneo y fichas jugadores
--     de ESE equipo; los jugadores sin equipo ("independientes") se pueden fichar siempre.
--   * Máximo de jugadores por plantilla: reyes_evento.max_jugadores (por defecto 6).
--   * Un jugador de tu plantilla puntúa los puntos reales del torneo (1 / ½ / 0 por ronda, 7 rondas).
--     Las jugadoras cuentan doble (igual que la regla del premio por equipos de las bases).
--   * Capitán: sus puntos se multiplican por capitan_mult (2). La puntuación de UN jugador en tu
--     plantilla nunca puede pasar de tope_jugador (14 = 7 rondas x 2): un jugador puede dar como
--     máximo 14 (7x2) y una jugadora, que ya cuenta doble, no se rompe con el capitán.
--   * Precio por Elo (cuadrático): las estrellas son caras. Se recalcula con
--     admin_reyes_recalcular_precios() y se puede fijar a mano por jugador (precio_manual).
--   * Los puntos NO se guardan: se calculan al leer a partir de reyes_resultados.
--   * Cierre de plantillas: reyes_evento.cierre (por defecto 2 ene 2027, 09:30 hora de Madrid,
--     antes de la ronda 1 a las 9:45). El servidor valida el cierre con su reloj.
--
-- Seguridad: RLS activada en todo. Los usuarios solo escriben con guardar_plantilla_reyes()
-- (SECURITY DEFINER, valida todo en servidor). El resto de escrituras son admin_reyes_*, que
-- comprueban es_root(). Las plantillas de otros solo se ven tras el cierre.
--
-- Modo prueba (por usuario): tabla reyes_preview. Quien esté en ella ve el evento encendido
-- aunque reyes_evento.activo sea false. Scripts en el repositorio de pruebas (no son migración).
--
-- Datos personales: solo se guardan nombre, Elo, FIDE ID y club/equipo de personas inscritas en un
-- torneo con lista pública en Chess-Results. NO se guarda fecha de nacimiento. Hay menores entre los
-- inscritos: revisar la política de privacidad antes de encender el evento (ver notas).
--
-- Requiere 0005 (es_root). No depende de 0140/0141.
-- Impacto en datos existentes: ninguno (solo tablas y funciones nuevas).
-- Aplicar con `npx supabase db push` o pegándola en el SQL Editor.
--
-- Para deshacerlo del todo (solo si no se ha usado): drop de las tablas reyes_* y de las
-- funciones *reyes*.

-- 1) Ajustes del evento ------------------------------------------------------------------------
create table if not exists public.reyes_evento (
  id integer primary key default 1 check (id = 1),
  nombre text not null default 'Torneo de Reyes',
  activo boolean not null default false,
  presupuesto numeric not null default 100 check (presupuesto > 0),
  max_jugadores integer not null default 6 check (max_jugadores between 1 and 30),
  tope_jugador numeric not null default 14 check (tope_jugador > 0),
  capitan_mult numeric not null default 2 check (capitan_mult >= 1),
  rondas integer not null default 7 check (rondas between 1 and 20),
  precio_base numeric not null default 3 check (precio_base >= 0),
  precio_coef numeric not null default 0.35 check (precio_coef >= 0),
  factor_mujer numeric not null default 1.4 check (factor_mujer >= 1),
  cierre timestamptz not null default ((timestamp '2027-01-02 09:30') at time zone 'Europe/Madrid'),
  updated_at timestamptz not null default now()
);
insert into public.reyes_evento (id) values (1) on conflict (id) do nothing;

-- 2) Equipos y jugadores del torneo ---------------------------------------------------------------
create table if not exists public.reyes_equipos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  premio boolean not null default false,     -- opta al premio por equipos (>= 15 inscritos el 20 dic)
  created_at timestamptz not null default now()
);
create unique index if not exists reyes_equipos_nombre_idx on public.reyes_equipos (lower(nombre));

create table if not exists public.reyes_jugadores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  fide_id text,
  elo integer check (elo is null or elo between 0 and 3000),
  club text,
  sexo text not null default 'M' check (sexo in ('M', 'F')),
  equipo_id uuid references public.reyes_equipos (id) on delete set null,
  inscrito boolean not null default true,    -- false = no se puede fichar (baja, sin pagar...)
  destacado boolean not null default false,  -- sale en "Estrellas del torneo"
  destacado_texto text,
  precio numeric not null default 3 check (precio >= 0),
  precio_manual boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists reyes_jugadores_fide_idx on public.reyes_jugadores (fide_id) where fide_id is not null;
create unique index if not exists reyes_jugadores_nombre_idx on public.reyes_jugadores (lower(nombre));
create index if not exists reyes_jugadores_equipo_idx on public.reyes_jugadores (equipo_id);

-- Resultado real de cada jugador en cada ronda (1, 0.5, 0; sin fila = aún no jugada).
create table if not exists public.reyes_resultados (
  jugador_id uuid not null references public.reyes_jugadores (id) on delete cascade,
  ronda integer not null check (ronda between 1 and 20),
  resultado numeric not null check (resultado in (0, 0.5, 1)),
  primary key (jugador_id, ronda)
);

-- 3) Plantillas de los usuarios -----------------------------------------------------------------
create table if not exists public.reyes_plantillas (
  user_id uuid primary key references auth.users (id) on delete cascade,
  equipo_id uuid references public.reyes_equipos (id) on delete set null,
  capitan_id uuid references public.reyes_jugadores (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.reyes_plantilla_jugadores (
  user_id uuid not null references public.reyes_plantillas (user_id) on delete cascade,
  jugador_id uuid not null references public.reyes_jugadores (id) on delete cascade,
  primary key (user_id, jugador_id)
);
create index if not exists reyes_plantilla_jugadores_jug_idx on public.reyes_plantilla_jugadores (jugador_id);

-- 4) Modo prueba por usuario ----------------------------------------------------------------------
create table if not exists public.reyes_preview (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  creado_en timestamptz not null default now()
);

-- RLS ------------------------------------------------------------------------------------------------
alter table public.reyes_evento enable row level security;
alter table public.reyes_equipos enable row level security;
alter table public.reyes_jugadores enable row level security;
alter table public.reyes_resultados enable row level security;
alter table public.reyes_plantillas enable row level security;
alter table public.reyes_plantilla_jugadores enable row level security;
alter table public.reyes_preview enable row level security;

-- El cliente lee SOLO por funciones. Lectura directa: solo root (y cada uno su plantilla).
drop policy if exists "root ve evento reyes" on public.reyes_evento;
create policy "root ve evento reyes" on public.reyes_evento for select to authenticated using (public.es_root());
drop policy if exists "root ve equipos reyes" on public.reyes_equipos;
create policy "root ve equipos reyes" on public.reyes_equipos for select to authenticated using (public.es_root());
drop policy if exists "root ve jugadores reyes" on public.reyes_jugadores;
create policy "root ve jugadores reyes" on public.reyes_jugadores for select to authenticated using (public.es_root());
drop policy if exists "root ve resultados reyes" on public.reyes_resultados;
create policy "root ve resultados reyes" on public.reyes_resultados for select to authenticated using (public.es_root());
drop policy if exists "ver mi plantilla reyes" on public.reyes_plantillas;
create policy "ver mi plantilla reyes" on public.reyes_plantillas
  for select to authenticated using (user_id = (select auth.uid()) or public.es_root());
drop policy if exists "ver mis fichajes reyes" on public.reyes_plantilla_jugadores;
create policy "ver mis fichajes reyes" on public.reyes_plantilla_jugadores
  for select to authenticated using (user_id = (select auth.uid()) or public.es_root());
-- reyes_preview: sin políticas (solo funciones SECURITY DEFINER / SQL Editor).

revoke insert, update, delete on
  public.reyes_evento, public.reyes_equipos, public.reyes_jugadores, public.reyes_resultados,
  public.reyes_plantillas, public.reyes_plantilla_jugadores
from anon, authenticated;
revoke all on public.reyes_preview from anon, authenticated;

-- 5) Funciones internas ---------------------------------------------------------------------------

create or replace function public.reyes_en_prueba(p_uid uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select p_uid is not null and exists (select 1 from reyes_preview where user_id = p_uid);
$$;
revoke all on function public.reyes_en_prueba(uuid) from public, anon, authenticated;

create or replace function public.reyes_activo_para(p_uid uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select p_uid is not null
     and (exists (select 1 from reyes_evento where id = 1 and activo)
          or public.reyes_en_prueba(p_uid));
$$;
revoke all on function public.reyes_activo_para(uuid) from public, anon, authenticated;

-- Precio por Elo (en M): base + coef * ((Elo - 1200) / 100)^2, x factor_mujer si es jugadora,
-- redondeado a 0,5. Sin Elo (o menos de 1200) cuenta como 1200.
create or replace function public.reyes_calcular_precio(p_elo integer, p_sexo text)
returns numeric
language sql
stable
security definer set search_path = public
as $$
  select round((
           (e.precio_base + e.precio_coef
              * power((greatest(coalesce(nullif(p_elo, 0), 1200), 1200) - 1200) / 100.0, 2))
           * case when p_sexo = 'F' then e.factor_mujer else 1 end
         ) * 2) / 2
  from reyes_evento e where e.id = 1;
$$;
revoke all on function public.reyes_calcular_precio(integer, text) from public, anon, authenticated;

-- Puntos que aporta UN jugador a una plantilla de Fantasy: puntos reales x2 si es jugadora,
-- x capitan_mult si es el capitán, con un tope por jugador (tope_jugador = 14).
create or replace function public.reyes_puntos_fantasy(p_base numeric, p_sexo text, p_capitan boolean)
returns numeric
language sql
stable
security definer set search_path = public
as $$
  select least(e.tope_jugador,
               coalesce(p_base, 0)
               * case when p_sexo = 'F' then 2 else 1 end
               * case when p_capitan then e.capitan_mult else 1 end)
  from reyes_evento e where e.id = 1;
$$;
revoke all on function public.reyes_puntos_fantasy(numeric, text, boolean) from public, anon, authenticated;

create or replace function public.reyes_puntos_usuario(p_user uuid)
returns numeric
language sql
stable
security definer set search_path = public
as $$
  select coalesce(sum(public.reyes_puntos_fantasy(b.base, j.sexo, j.id = pl.capitan_id)), 0)
  from reyes_plantillas pl
  join reyes_plantilla_jugadores pj on pj.user_id = pl.user_id
  join reyes_jugadores j on j.id = pj.jugador_id
  left join lateral (select coalesce(sum(r.resultado), 0) as base
                     from reyes_resultados r where r.jugador_id = j.id) b on true
  where pl.user_id = p_user;
$$;
revoke all on function public.reyes_puntos_usuario(uuid) from public, anon, authenticated;

-- Puntos reales de tu plantilla (sin x2 de jugadoras, sin capitán, sin tope): desempate.
create or replace function public.reyes_puntos_reales_usuario(p_user uuid)
returns numeric
language sql
stable
security definer set search_path = public
as $$
  select coalesce(sum(r.resultado), 0)
  from reyes_plantilla_jugadores pj
  join reyes_resultados r on r.jugador_id = pj.jugador_id
  where pj.user_id = p_user;
$$;
revoke all on function public.reyes_puntos_reales_usuario(uuid) from public, anon, authenticated;

-- 6) Lectura para el cliente --------------------------------------------------------------------------

create or replace function public.reyes_config()
returns jsonb
language sql
stable
security definer set search_path = public
as $$
  select jsonb_build_object('activo', public.reyes_activo_para(auth.uid()), 'nombre', e.nombre)
  from reyes_evento e
  where e.id = 1 and auth.uid() is not null;
$$;
revoke all on function public.reyes_config() from public, anon;
grant execute on function public.reyes_config() to authenticated;

-- Todo lo que necesita la pantalla del evento en una sola llamada.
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
      'destacado', x.destacado, 'destacado_texto', x.destacado_texto,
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

-- Clasificación del Fantasy del evento (quien ha guardado plantilla).
create or replace function public.reyes_clasificacion()
returns table (
  posicion integer,
  nombre_manager text,
  equipo_nombre text,
  puntos numeric,
  puntos_reales numeric,
  jugadores integer,
  es_yo boolean,
  user_id uuid
)
language sql
stable
security definer set search_path = public
as $$
  with base as (
    select pl.user_id,
           public.reyes_puntos_usuario(pl.user_id) as puntos,
           public.reyes_puntos_reales_usuario(pl.user_id) as reales,
           (select count(*)::integer from reyes_plantilla_jugadores pj where pj.user_id = pl.user_id) as n,
           pl.equipo_id
    from reyes_plantillas pl
  )
  select (rank() over (order by b.puntos desc, b.reales desc))::integer,
         pr.nombre,
         q.nombre,
         b.puntos, b.reales, b.n,
         b.user_id = auth.uid(),
         b.user_id
  from base b
  join profiles pr on pr.id = b.user_id
  left join reyes_equipos q on q.id = b.equipo_id
  where public.reyes_activo_para(auth.uid())
  order by 1, pr.nombre;
$$;
revoke all on function public.reyes_clasificacion() from public, anon;
grant execute on function public.reyes_clasificacion() to authenticated;

-- Clasificación REAL por equipos del torneo (información, como en las bases: puntos de todos los
-- integrantes y las jugadoras cuentan doble). Sin tope ni capitán.
create or replace function public.reyes_clasificacion_equipos()
returns table (
  posicion integer,
  equipo_id uuid,
  nombre text,
  premio boolean,
  integrantes integer,
  puntos numeric,
  puntos_reales numeric
)
language sql
stable
security definer set search_path = public
as $$
  with t as (
    select q.id, q.nombre, q.premio,
           (select count(*)::integer from reyes_jugadores j where j.equipo_id = q.id and j.inscrito) as n,
           coalesce(sum(r.resultado * case when j.sexo = 'F' then 2 else 1 end), 0) as puntos,
           coalesce(sum(r.resultado), 0) as reales
    from reyes_equipos q
    left join reyes_jugadores j on j.equipo_id = q.id and j.inscrito
    left join reyes_resultados r on r.jugador_id = j.id
    group by q.id, q.nombre, q.premio
  )
  select (rank() over (order by t.puntos desc, t.reales desc))::integer,
         t.id, t.nombre, t.premio, t.n, t.puntos, t.reales
  from t
  where public.reyes_activo_para(auth.uid()) and t.n > 0
  order by 1, t.nombre;
$$;
revoke all on function public.reyes_clasificacion_equipos() from public, anon;
grant execute on function public.reyes_clasificacion_equipos() to authenticated;

-- Plantilla de otro usuario: solo cuando las plantillas ya están cerradas (o la propia).
create or replace function public.reyes_ver_plantilla(p_user uuid)
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_e reyes_evento%rowtype;
  v_pl reyes_plantillas%rowtype;
begin
  if auth.uid() is null or not public.reyes_activo_para(auth.uid()) then return null; end if;
  select * into v_e from reyes_evento where id = 1;
  if p_user <> auth.uid() and now() < v_e.cierre and not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Las plantillas se verán cuando se cierren.');
  end if;
  select * into v_pl from reyes_plantillas where user_id = p_user;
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
      where pj.user_id = p_user), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.reyes_ver_plantilla(uuid) from public, anon;
grant execute on function public.reyes_ver_plantilla(uuid) to authenticated;

-- 7) Escritura de los usuarios ----------------------------------------------------------------------

-- Guarda (reemplaza) mi plantilla. Valida todo en el servidor.
create or replace function public.guardar_plantilla_reyes(
  p_equipo uuid,
  p_jugadores uuid[],
  p_capitan uuid
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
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

  insert into reyes_plantillas (user_id, equipo_id, capitan_id)
  values (v_uid, p_equipo, p_capitan)
  on conflict (user_id) do update
    set equipo_id = excluded.equipo_id, capitan_id = excluded.capitan_id, updated_at = now();
  delete from reyes_plantilla_jugadores where user_id = v_uid;
  insert into reyes_plantilla_jugadores (user_id, jugador_id)
  select v_uid, x from unnest(v_ids) x;

  return jsonb_build_object('ok', true, 'coste', v_coste);
end;
$$;
revoke all on function public.guardar_plantilla_reyes(uuid, uuid[], uuid) from public, anon;
grant execute on function public.guardar_plantilla_reyes(uuid, uuid[], uuid) to authenticated;

-- 8) Administración (todo comprueba es_root()) -------------------------------------------------------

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
        'rondas', (select coalesce(jsonb_object_agg(r.ronda::text, r.resultado), '{}'::jsonb)
                     from reyes_resultados r where r.jugador_id = j.id)
      ) order by j.elo desc nulls last, j.nombre), '[]'::jsonb) from reyes_jugadores j),
    'plantillas', (select count(*) from reyes_plantillas),
    'en_prueba', (select count(*) from reyes_preview)
  );
end;
$$;
revoke all on function public.admin_reyes_estado() from public, anon;
grant execute on function public.admin_reyes_estado() to authenticated;

-- Ajustes (lo que se pasa a null no cambia). OJO: cambiar presupuesto o máximo con plantillas ya
-- guardadas no revisa esas plantillas; hazlo antes de abrir el evento.
create or replace function public.admin_reyes_ajustes(
  p_activo boolean default null,
  p_presupuesto numeric default null,
  p_max_jugadores integer default null,
  p_tope_jugador numeric default null,
  p_capitan_mult numeric default null,
  p_cierre timestamptz default null,
  p_precio_base numeric default null,
  p_precio_coef numeric default null,
  p_factor_mujer numeric default null,
  p_rondas integer default null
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
    precio_base = coalesce(p_precio_base, precio_base),
    precio_coef = coalesce(p_precio_coef, precio_coef),
    factor_mujer = coalesce(p_factor_mujer, factor_mujer),
    rondas = coalesce(p_rondas, rondas),
    updated_at = now()
  where id = 1;
  return jsonb_build_object('ok', true);
exception when check_violation then
  return jsonb_build_object('ok', false, 'mensaje', 'Algún valor está fuera de rango.');
end;
$$;
revoke all on function public.admin_reyes_ajustes(boolean, numeric, integer, numeric, numeric, timestamptz, numeric, numeric, numeric, integer) from public, anon;
grant execute on function public.admin_reyes_ajustes(boolean, numeric, integer, numeric, numeric, timestamptz, numeric, numeric, numeric, integer) to authenticated;

-- Recalcula el precio de todos los jugadores sin precio manual.
create or replace function public.admin_reyes_recalcular_precios()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_n integer;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  update reyes_jugadores j
  set precio = public.reyes_calcular_precio(j.elo, j.sexo)
  where not j.precio_manual;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'actualizados', v_n);
end;
$$;
revoke all on function public.admin_reyes_recalcular_precios() from public, anon;
grant execute on function public.admin_reyes_recalcular_precios() to authenticated;

-- Carga/actualiza participantes (idempotente, se puede repetir cuantas veces haga falta).
-- p_jugadores: [{"nombre": "...", "fide_id": "...", "elo": 2100, "club": "..."}]
-- Se busca primero por FIDE ID y luego por nombre (sin distinguir mayúsculas). Al actualizar solo
-- se tocan nombre, Elo, FIDE ID y club: sexo, equipo, destacado, inscrito y precio manual se
-- conservan. Jugadores nuevos: inscrito = true, sexo 'M', sin equipo.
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
  v_id uuid;
  v_nuevos integer := 0;
  v_act integer := 0;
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

    v_id := null;
    if v_fide is not null then
      select id into v_id from reyes_jugadores where fide_id = v_fide;
    end if;
    if v_id is null then
      select id into v_id from reyes_jugadores where lower(nombre) = lower(v_nombre);
    end if;

    if v_id is null then
      insert into reyes_jugadores (nombre, fide_id, elo, club, precio)
      values (v_nombre, v_fide, v_elo, v_club, public.reyes_calcular_precio(v_elo, 'M'));
      v_nuevos := v_nuevos + 1;
    else
      update reyes_jugadores set
        nombre = v_nombre,
        fide_id = coalesce(v_fide, fide_id),
        elo = coalesce(v_elo, elo),
        club = coalesce(v_club, club)
      where id = v_id;
      v_act := v_act + 1;
    end if;
  end loop;

  update reyes_jugadores j set precio = public.reyes_calcular_precio(j.elo, j.sexo)
  where not j.precio_manual;

  return jsonb_build_object('ok', true, 'nuevos', v_nuevos, 'actualizados', v_act);
end;
$$;
revoke all on function public.admin_reyes_importar_jugadores(jsonb) from public, anon;
grant execute on function public.admin_reyes_importar_jugadores(jsonb) to authenticated;

-- Marca como jugadoras (sexo 'F') a las personas de la lista de nombres (sin distinguir mayúsculas).
-- Devuelve los nombres que no ha encontrado. Con p_resto_hombres = true, el resto pasa a 'M'.
create or replace function public.admin_reyes_marcar_jugadoras(p_nombres text[], p_resto_hombres boolean default false)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_n integer;
  v_no jsonb;
  v_lista text[];
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  select coalesce(array_agg(lower(btrim(x))), '{}') into v_lista
  from unnest(coalesce(p_nombres, '{}')) x where btrim(x) <> '';

  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_no
  from unnest(coalesce(p_nombres, '{}')) x
  where btrim(x) <> '' and not exists (select 1 from reyes_jugadores j where lower(j.nombre) = lower(btrim(x)));

  if p_resto_hombres then
    update reyes_jugadores set sexo = 'M' where lower(nombre) <> all (v_lista) and sexo <> 'M';
  end if;
  update reyes_jugadores set sexo = 'F' where lower(nombre) = any (v_lista) and sexo <> 'F';
  get diagnostics v_n = row_count;

  update reyes_jugadores j set precio = public.reyes_calcular_precio(j.elo, j.sexo) where not j.precio_manual;
  return jsonb_build_object('ok', true, 'cambiadas', v_n, 'no_encontrados', v_no);
end;
$$;
revoke all on function public.admin_reyes_marcar_jugadoras(text[], boolean) from public, anon;
grant execute on function public.admin_reyes_marcar_jugadoras(text[], boolean) to authenticated;

-- Edita un jugador. p_datos admite: sexo ('M'|'F'), equipo_id (uuid o null), inscrito (bool),
-- destacado (bool), destacado_texto (text), elo (int), precio (número = precio manual; null = automático).
create or replace function public.admin_reyes_jugador_guardar(p_id uuid, p_datos jsonb)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  j reyes_jugadores%rowtype;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  select * into j from reyes_jugadores where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'mensaje', 'Ese jugador no existe.');
  end if;

  if p_datos ? 'sexo' then
    if p_datos->>'sexo' not in ('M', 'F') then
      return jsonb_build_object('ok', false, 'mensaje', 'Sexo no válido.');
    end if;
    j.sexo := p_datos->>'sexo';
  end if;
  if p_datos ? 'equipo_id' then
    j.equipo_id := nullif(p_datos->>'equipo_id', '')::uuid;
  end if;
  if p_datos ? 'inscrito' then j.inscrito := (p_datos->>'inscrito')::boolean; end if;
  if p_datos ? 'destacado' then j.destacado := (p_datos->>'destacado')::boolean; end if;
  if p_datos ? 'destacado_texto' then j.destacado_texto := nullif(btrim(p_datos->>'destacado_texto'), ''); end if;
  if p_datos ? 'elo' then j.elo := nullif(p_datos->>'elo', '')::integer; end if;
  if p_datos ? 'precio' then
    if nullif(p_datos->>'precio', '') is null then
      j.precio_manual := false;
    else
      j.precio := (p_datos->>'precio')::numeric;
      j.precio_manual := true;
    end if;
  end if;
  if not j.precio_manual then
    j.precio := public.reyes_calcular_precio(j.elo, j.sexo);
  end if;

  update reyes_jugadores set
    sexo = j.sexo, equipo_id = j.equipo_id, inscrito = j.inscrito, destacado = j.destacado,
    destacado_texto = j.destacado_texto, elo = j.elo, precio = j.precio, precio_manual = j.precio_manual
  where id = p_id;
  return jsonb_build_object('ok', true);
exception when others then
  return jsonb_build_object('ok', false, 'mensaje', 'Algún dato no es válido.');
end;
$$;
revoke all on function public.admin_reyes_jugador_guardar(uuid, jsonb) from public, anon;
grant execute on function public.admin_reyes_jugador_guardar(uuid, jsonb) to authenticated;

-- Equipos: crear/editar (p_id null = crear) y borrar.
create or replace function public.admin_reyes_equipo_guardar(p_id uuid, p_nombre text, p_premio boolean)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_nombre text := nullif(btrim(coalesce(p_nombre, '')), '');
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  if v_nombre is null then
    return jsonb_build_object('ok', false, 'mensaje', 'Pon un nombre al equipo.');
  end if;
  if exists (select 1 from reyes_equipos where lower(nombre) = lower(v_nombre) and id is distinct from p_id) then
    return jsonb_build_object('ok', false, 'mensaje', 'Ya hay un equipo con ese nombre.');
  end if;
  if p_id is null then
    insert into reyes_equipos (nombre, premio) values (v_nombre, coalesce(p_premio, false));
  else
    update reyes_equipos set nombre = v_nombre, premio = coalesce(p_premio, premio) where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_reyes_equipo_guardar(uuid, text, boolean) from public, anon;
grant execute on function public.admin_reyes_equipo_guardar(uuid, text, boolean) to authenticated;

create or replace function public.admin_reyes_equipo_borrar(p_id uuid)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  -- Los jugadores quedan sin equipo (on delete set null) y las plantillas que lo elegían, también.
  delete from reyes_equipos where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_reyes_equipo_borrar(uuid) from public, anon;
grant execute on function public.admin_reyes_equipo_borrar(uuid) to authenticated;

-- Crea un equipo con el nombre de un club (si no existe) y le asigna los jugadores de ese club
-- que aún no tienen equipo. Útil con la columna "Club" de Chess-Results.
create or replace function public.admin_reyes_equipo_desde_club(p_club text, p_premio boolean default false)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_id uuid;
  v_n integer;
  v_club text := nullif(btrim(coalesce(p_club, '')), '');
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  if v_club is null then
    return jsonb_build_object('ok', false, 'mensaje', 'Falta el club.');
  end if;
  select id into v_id from reyes_equipos where lower(nombre) = lower(v_club);
  if v_id is null then
    insert into reyes_equipos (nombre, premio) values (v_club, coalesce(p_premio, false)) returning id into v_id;
  end if;
  update reyes_jugadores set equipo_id = v_id
  where lower(club) = lower(v_club) and equipo_id is null;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'asignados', v_n);
end;
$$;
revoke all on function public.admin_reyes_equipo_desde_club(text, boolean) from public, anon;
grant execute on function public.admin_reyes_equipo_desde_club(text, boolean) to authenticated;

-- Resultados reales de una ronda: [{"jugador_id": "...", "resultado": 1}] (0, 0.5 o 1). Idempotente.
-- Un resultado null borra el de ese jugador en esa ronda.
create or replace function public.admin_reyes_resultados_ronda(p_ronda integer, p_resultados jsonb)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  r jsonb;
  v_n integer := 0;
  v_res numeric;
begin
  if not public.es_root() then
    return jsonb_build_object('ok', false, 'mensaje', 'Solo el administrador.');
  end if;
  if p_ronda is null or p_ronda not between 1 and 20 then
    return jsonb_build_object('ok', false, 'mensaje', 'Ronda no válida.');
  end if;
  if p_resultados is null or jsonb_typeof(p_resultados) <> 'array' then
    return jsonb_build_object('ok', false, 'mensaje', 'Lista de resultados no válida.');
  end if;
  for r in select * from jsonb_array_elements(p_resultados) loop
    if not exists (select 1 from reyes_jugadores where id = (r->>'jugador_id')::uuid) then continue; end if;
    if r->>'resultado' is null then
      delete from reyes_resultados where jugador_id = (r->>'jugador_id')::uuid and ronda = p_ronda;
    else
      v_res := (r->>'resultado')::numeric;
      if v_res not in (0, 0.5, 1) then continue; end if;
      insert into reyes_resultados (jugador_id, ronda, resultado)
      values ((r->>'jugador_id')::uuid, p_ronda, v_res)
      on conflict (jugador_id, ronda) do update set resultado = excluded.resultado;
    end if;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'guardados', v_n);
end;
$$;
revoke all on function public.admin_reyes_resultados_ronda(integer, jsonb) from public, anon;
grant execute on function public.admin_reyes_resultados_ronda(integer, jsonb) to authenticated;

-- RECORDATORIO DE ACTIVACIÓN (todo a mano, desde Admin > Reyes; nada es automático):
--   1. Cargar jugadores (Importar desde Chess-Results), marcar jugadoras, crear equipos y asignarlos.
--   2. Marcar estrellas (destacado + texto), revisar precios y presupuesto.
--   3. Probar con un usuario en modo prueba (reyes_preview) ANTES de encender.
--   4. Encender el evento (activo = true). No cambia saldos ni plantillas del juego normal.
--   5. Durante el torneo: importar cada ronda (resultados reales).
--   6. Esta migración no envía push ni crea torneos en `tournaments`.
