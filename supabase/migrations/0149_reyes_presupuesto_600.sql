-- 0149: Torneo de Reyes, nueva escala de presupuesto y precios (ajuste sobre 0148, ya aplicada).
--
-- 0148 dejó presupuesto 100 M y precios bajos (base 3, coef 0,35). Se pasa a presupuesto 600 M con
-- máximo 6 jugadores y a una escala en la que una estrella cuesta ~150 M:
--   precio = base 10 + coef 0,8 * ((Elo - 1200) / 100)^2  (x factor_mujer 1,4 si es jugadora)
--   Elo 1200 -> 10 M | 1500 -> 17 M | 1800 -> 39 M | 2000 -> 61 M | 2200 -> 90 M
--   Elo 2400 -> 125 M | 2500 -> 145 M | 2600 -> 167 M
--
-- Qué hace:
--   1. Cambia los valores por defecto de las columnas (solo afecta a filas nuevas).
--   2. Actualiza la fila de ajustes SOLO si todavía tiene los valores por defecto antiguos de 0148
--      (si el administrador ya los cambió a mano, no se tocan).
--   3. Recalcula el precio de los jugadores sin precio manual (precio_manual = false).
--
-- NO enciende el evento: `reyes_evento.activo` no se toca (sigue como esté, apagado por defecto).
-- No cambia funciones ni tablas, ni toca saldos ni plantillas del juego normal, ni borra datos.
-- Idempotente: se puede repetir sin efecto extra. No edites 0148 (ya aplicada): este es el delta.
-- Impacto en datos existentes: cambia los precios de los jugadores de Reyes con precio_manual = false
-- (los editados a mano, precio_manual = true, no se tocan). Las plantillas ya guardadas (p. ej. de
-- pruebas) pasan a costar más con la nueva escala y el límite pasa a ser 600 M: revisarlas o borrar
-- los datos DEMO antes de encender el evento.
-- NOTA: la 0150 sustituye esta fórmula de precios por los precios de mercado normales del juego.
-- Aplicar con `npx supabase db push` o pegándola en el SQL Editor.

alter table public.reyes_evento alter column presupuesto set default 600;
alter table public.reyes_evento alter column precio_base set default 10;
alter table public.reyes_evento alter column precio_coef set default 0.8;

update public.reyes_evento
   set presupuesto = 600,
       updated_at = now()
 where id = 1 and presupuesto = 100;

update public.reyes_evento
   set precio_base = 10,
       precio_coef = 0.8,
       updated_at = now()
 where id = 1 and precio_base = 3 and precio_coef = 0.35;

update public.reyes_jugadores j
   set precio = public.reyes_calcular_precio(j.elo, j.sexo)
 where not j.precio_manual;
