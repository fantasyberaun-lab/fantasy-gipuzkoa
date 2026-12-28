-- Torneo de Reyes: LIMPIEZA de lo que la carga antigua metió en `players`. NO es una migración: lo ejecutas tú
-- (SQL Editor de Supabase) DESPUÉS de revisar scripts/reyes-limpieza-consulta.sql y de aplicar la 0153.
--
-- Qué hace, todo dentro de una transacción:
--   1) Candidatos = los del criterio de reyes-limpieza-consulta.sql (creados por la carga de Reyes).
--   2) Comprueba, mirando TODAS las claves foráneas que apuntan a players, que ningún candidato tiene datos
--      del juego (plantillas, ofertas, pujas, inscripciones, resultados...). Los que sí los tengan se
--      EXCLUYEN y se listan en el informe: esos hay que revisarlos a mano.
--      (Se ignoran solo reyes_jugadores.player_id y el histórico de valor, que se crea solo al dar de alta.)
--   3) Menores (>= 2013): borra su fila de reyes_jugadores (si no está en ninguna plantilla de Reyes) y de players.
--   4) No federados: desenlaza reyes_jugadores.player_id y borra solo su fila de players.
--   5) Muestra un informe. Termina en ROLLBACK: nada queda guardado hasta que cambies la última línea a COMMIT.
-- Es irreversible una vez confirmado (haz antes una copia/backup si quieres poder volver atrás).

begin;

create temp table _cand on commit drop as
select p.id as player_id, j.id as jugador_id,
       (p.anio_nacimiento >= 2013) as menor,
       p.nombre
from players p
join reyes_jugadores j on j.player_id = p.id
where p.created_at >= (select min(created_at) from reyes_jugadores)
  and (p.anio_nacimiento >= 2013
       or p.fide_id is null or p.anio_nacimiento is null or p.sexo is null);

create temp table _excluidos (player_id uuid, tabla text, filas bigint) on commit drop;

do $$
declare
  fk record;
  v_n bigint;
begin
  for fk in
    select c.conrelid::regclass::text as tabla, a.attname as columna
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.players'::regclass and array_length(c.conkey, 1) = 1
      and c.conrelid::regclass::text not in ('reyes_jugadores', 'player_value_history',
                                             'public.reyes_jugadores', 'public.player_value_history')
  loop
    execute format(
      'insert into _excluidos select r.%1$I, %2$L, count(*) from %3$s r where r.%1$I in (select player_id from _cand) group by r.%1$I',
      fk.columna, fk.tabla, fk.tabla);
  end loop;
end $$;

-- Menores: fuera de reyes_jugadores (salvo si están en alguna plantilla de Reyes) y de players.
delete from reyes_jugadores j
where j.id in (select jugador_id from _cand where menor and player_id not in (select player_id from _excluidos))
  and not exists (select 1 from reyes_plantilla_jugadores pj where pj.jugador_id = j.id);

-- No federados y menores que sigan en reyes_jugadores: desenlazar antes de borrar de players.
update reyes_jugadores j set player_id = null
where j.player_id in (select player_id from _cand where player_id not in (select player_id from _excluidos));

delete from players p
where p.id in (select player_id from _cand where player_id not in (select player_id from _excluidos));

-- Informe
select 'borrados de players' as concepto, count(*)::text as valor
  from _cand where player_id not in (select player_id from _excluidos)
union all
select 'excluidos (tienen datos del juego): ' || c.nombre, string_agg(e.tabla || ' x' || e.filas, ', ')
  from _excluidos e join _cand c on c.player_id = e.player_id group by c.nombre
union all
select 'menores que siguen en reyes_jugadores (están en una plantilla de Reyes): ' || c.nombre, c.jugador_id::text
  from _cand c join reyes_jugadores j on j.id = c.jugador_id where c.menor;

rollback;  -- cambia a COMMIT; cuando el informe te parezca bien (vuelve a ejecutar el script entero)
