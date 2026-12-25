-- 0160: Liga por equipos 2027 (Liga Gipuzkoana): equipos, grupos y encuentros leídos de Kirolak.
--
-- Primer paso de la liga por equipos: datos de EQUIPO (quién juega contra quién cada jornada y el marcador
-- del encuentro, puntos de tablero, p. ej. 3-1). De ahí salen:
--   liga_eq_competiciones  una competición de Kirolak (ref + cat), p. ej. "Primera"
--   liga_eq_equipos        equipos de cada grupo (id de Kirolak = kirolak_id)
--   liga_eq_encuentros     emparejamientos por jornada, con marcador (null = sin jugar)
-- Alineaciones, orden de fuerza y puntos por jugador irán en migraciones posteriores.
-- Va APARTE del campeonato individual y del Torneo de Reyes: no toca saldos, plantillas ni mercado.
--
-- RLS: lectura para cualquier usuario registrado (son datos públicos de equipos, sin personas); la escritura
-- solo por la función admin_liga_eq_importar (security definer, solo root). Reimportar es idempotente:
-- actualiza nombres, fechas y marcadores sin duplicar.
-- Impacto en datos: ninguno (tablas nuevas). Aplicar con `supabase db push` o en el SQL Editor.

create table if not exists public.liga_eq_competiciones (
  id uuid primary key default gen_random_uuid(),
  kirolak_ref integer not null,
  kirolak_cat integer not null,
  url text,
  actualizado_en timestamptz not null default now(),
  unique (kirolak_ref, kirolak_cat)
);

create table if not exists public.liga_eq_equipos (
  id uuid primary key default gen_random_uuid(),
  competicion_id uuid not null references public.liga_eq_competiciones(id) on delete cascade,
  grupo integer not null,
  grupo_nombre text not null,
  kirolak_id integer not null,
  nombre text not null,
  unique (competicion_id, kirolak_id)
);

create table if not exists public.liga_eq_encuentros (
  id uuid primary key default gen_random_uuid(),
  competicion_id uuid not null references public.liga_eq_competiciones(id) on delete cascade,
  grupo integer not null,
  jornada integer not null,
  fecha date,
  local_id uuid not null references public.liga_eq_equipos(id) on delete cascade,
  visitante_id uuid not null references public.liga_eq_equipos(id) on delete cascade,
  puntos_local numeric(3,1),
  puntos_visitante numeric(3,1),
  unique (competicion_id, jornada, local_id),
  check (local_id <> visitante_id),
  check ((puntos_local is null) = (puntos_visitante is null))
);
create index if not exists liga_eq_encuentros_fecha_idx on public.liga_eq_encuentros (competicion_id, fecha);

alter table public.liga_eq_competiciones enable row level security;
alter table public.liga_eq_equipos enable row level security;
alter table public.liga_eq_encuentros enable row level security;

drop policy if exists "lee competiciones liga equipos" on public.liga_eq_competiciones;
create policy "lee competiciones liga equipos" on public.liga_eq_competiciones for select to authenticated using (true);
drop policy if exists "lee equipos liga equipos" on public.liga_eq_equipos;
create policy "lee equipos liga equipos" on public.liga_eq_equipos for select to authenticated using (true);
drop policy if exists "lee encuentros liga equipos" on public.liga_eq_encuentros;
create policy "lee encuentros liga equipos" on public.liga_eq_encuentros for select to authenticated using (true);

revoke insert, update, delete on public.liga_eq_competiciones, public.liga_eq_equipos, public.liga_eq_encuentros
  from anon, authenticated;

-- Guarda lo leído de Kirolak (JSON de lib/importador/kirolak.ts: CompeticionKirolak). Solo root.
-- Devuelve { equipos, encuentros, jugados }.
create or replace function public.admin_liga_eq_importar(p_datos jsonb)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_comp uuid;
  g jsonb;
  e jsonb;
  v_local uuid;
  v_visit uuid;
  v_n_equipos integer := 0;
  v_n_enc integer := 0;
  v_n_jugados integer := 0;
  v_pl numeric;
  v_pv numeric;
begin
  if not public.es_root() then
    raise exception 'Solo el administrador puede importar la liga por equipos';
  end if;

  insert into liga_eq_competiciones (kirolak_ref, kirolak_cat, url, actualizado_en)
  values ((p_datos->>'ref')::integer, (p_datos->>'cat')::integer, p_datos->>'url', now())
  on conflict (kirolak_ref, kirolak_cat)
  do update set url = excluded.url, actualizado_en = now()
  returning id into v_comp;

  for g in select * from jsonb_array_elements(coalesce(p_datos->'grupos', '[]'::jsonb)) loop
    for e in select * from jsonb_array_elements(coalesce(g->'equipos', '[]'::jsonb)) loop
      insert into liga_eq_equipos (competicion_id, grupo, grupo_nombre, kirolak_id, nombre)
      values (v_comp, (g->>'grupo')::integer, g->>'nombre', (e->>'kirolakId')::integer, e->>'nombre')
      on conflict (competicion_id, kirolak_id)
      do update set grupo = excluded.grupo, grupo_nombre = excluded.grupo_nombre, nombre = excluded.nombre;
      v_n_equipos := v_n_equipos + 1;
    end loop;

    for e in select * from jsonb_array_elements(coalesce(g->'encuentros', '[]'::jsonb)) loop
      select id into v_local from liga_eq_equipos
        where competicion_id = v_comp and kirolak_id = (e->'local'->>'kirolakId')::integer;
      select id into v_visit from liga_eq_equipos
        where competicion_id = v_comp and kirolak_id = (e->'visitante'->>'kirolakId')::integer;
      if v_local is null or v_visit is null then continue; end if;

      v_pl := nullif(e->>'puntosLocal', '')::numeric;
      v_pv := nullif(e->>'puntosVisitante', '')::numeric;
      if v_pl is null or v_pv is null then v_pl := null; v_pv := null; end if;

      insert into liga_eq_encuentros (competicion_id, grupo, jornada, fecha, local_id, visitante_id, puntos_local, puntos_visitante)
      values (v_comp, (g->>'grupo')::integer, (e->>'jornada')::integer, nullif(e->>'fecha', '')::date,
              v_local, v_visit, v_pl, v_pv)
      on conflict (competicion_id, jornada, local_id)
      do update set grupo = excluded.grupo, fecha = excluded.fecha, visitante_id = excluded.visitante_id,
                    puntos_local = excluded.puntos_local, puntos_visitante = excluded.puntos_visitante;
      v_n_enc := v_n_enc + 1;
      if v_pl is not null then v_n_jugados := v_n_jugados + 1; end if;
    end loop;
  end loop;

  return jsonb_build_object('equipos', v_n_equipos, 'encuentros', v_n_enc, 'jugados', v_n_jugados);
end;
$$;
revoke all on function public.admin_liga_eq_importar(jsonb) from public, anon;
grant execute on function public.admin_liga_eq_importar(jsonb) to authenticated;
