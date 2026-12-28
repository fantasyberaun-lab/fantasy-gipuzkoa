-- Torneo de Reyes: QUÉ jugadores dio de alta la carga antigua en `players` y ahora no deberían estar.
-- SOLO LEE (select): no modifica nada. Pégalo en el SQL Editor de Supabase y revisa el resultado.
--
-- Criterio: jugadores enlazados con reyes_jugadores (player_id) y CREADOS en `players` a partir de la primera
-- carga de Reyes (los anteriores —ligas, Mundial...— no se tocan nunca), que además:
--   - "menor":        nacieron en 2013 o después (menores de 14 años en 2027). Hay que quitarlos del juego
--                     y también de reyes_jugadores (no puede aparecer su nombre sin permiso explícito).
--   - "no federado":  sin FIDE ID, sin año de nacimiento o sin sexo. Salen de `players`, pero siguen en
--                     reyes_jugadores (desenlazados) porque pueden participar en el torneo.
select
  case when p.anio_nacimiento >= 2013 then 'menor' else 'no federado' end as motivo,
  p.id as player_id, p.nombre, p.fide_id, p.anio_nacimiento, p.sexo, p.activo, p.created_at,
  j.id as reyes_jugador_id,
  exists (select 1 from reyes_plantilla_jugadores pj where pj.jugador_id = j.id) as en_plantilla_reyes
from players p
join reyes_jugadores j on j.player_id = p.id
where p.created_at >= (select min(created_at) from reyes_jugadores)
  and (p.anio_nacimiento >= 2013
       or p.fide_id is null or p.anio_nacimiento is null or p.sexo is null)
order by motivo, p.nombre;
