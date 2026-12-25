// Consultas de la liga por equipos (0160). Los datos vienen de Kirolak vía el importador.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { CompeticionKirolak } from "@/lib/importador/kirolak";
import type { DivisionLiga, EquipoLiga, GrupoLiga } from "@/lib/ligaEquipos";

export interface ResumenImportacionLigaEquipos {
  equipos: number;
  encuentros: number;
  jugados: number;
}

// Solo root (la función lo comprueba). Idempotente: reimportar actualiza marcadores y fechas.
export async function adminLigaEquiposImportar(
  supabase: SupabaseClient,
  competicion: CompeticionKirolak
): Promise<{ ok: true; resumen: ResumenImportacionLigaEquipos } | { ok: false; mensaje: string }> {
  const { data, error } = await supabase.rpc("admin_liga_eq_importar", { p_datos: competicion });
  if (error) return { ok: false, mensaje: error.message };
  return { ok: true, resumen: data as ResumenImportacionLigaEquipos };
}

// ---------- Lectura para los managers (solo lectura, RLS abierta a usuarios registrados) ----------

type Fila = Record<string, unknown>;

export async function fetchLigaEquipos(supabase: SupabaseClient): Promise<DivisionLiga[]> {
  const [comps, equipos, encuentros] = await Promise.all([
    supabase.from("liga_eq_competiciones").select("id, kirolak_cat"),
    supabase.from("liga_eq_equipos").select("id, competicion_id, grupo, grupo_nombre, nombre"),
    supabase
      .from("liga_eq_encuentros")
      .select("id, competicion_id, grupo, jornada, fecha, local_id, visitante_id, puntos_local, puntos_visitante"),
  ]);
  if (comps.error || equipos.error || encuentros.error) return [];

  const equipoPorId = new Map<string, EquipoLiga>(
    ((equipos.data ?? []) as Fila[]).map((e) => [
      e.id as string,
      { id: e.id as string, nombre: e.nombre as string },
    ])
  );

  return ((comps.data ?? []) as Fila[])
    .map((c) => {
      const delGrupo = new Map<number, GrupoLiga>();
      for (const e of (equipos.data ?? []) as Fila[]) {
        if (e.competicion_id !== c.id) continue;
        const gr = e.grupo as number;
        const g = delGrupo.get(gr) ?? { grupo: gr, nombre: e.grupo_nombre as string, equipos: [], encuentros: [] };
        g.equipos.push(equipoPorId.get(e.id as string)!);
        delGrupo.set(gr, g);
      }
      for (const e of (encuentros.data ?? []) as Fila[]) {
        if (e.competicion_id !== c.id) continue;
        const local = equipoPorId.get(e.local_id as string);
        const visitante = equipoPorId.get(e.visitante_id as string);
        const g = delGrupo.get(e.grupo as number);
        if (!local || !visitante || !g) continue;
        g.encuentros.push({
          id: e.id as string,
          jornada: e.jornada as number,
          fecha: (e.fecha as string | null) ?? null,
          local,
          visitante,
          puntosLocal: e.puntos_local === null ? null : Number(e.puntos_local),
          puntosVisitante: e.puntos_visitante === null ? null : Number(e.puntos_visitante),
        });
      }
      const grupos = [...delGrupo.values()].sort((a, b) => a.grupo - b.grupo);
      for (const g of grupos) {
        g.equipos.sort((a, b) => a.nombre.localeCompare(b.nombre));
        g.encuentros.sort((a, b) => a.jornada - b.jornada || a.local.nombre.localeCompare(b.local.nombre));
      }
      return { cat: c.kirolak_cat as number, grupos } satisfies DivisionLiga;
    })
    .filter((d) => d.grupos.length > 0);
}
