"use client";

import { useEffect, useMemo, useState } from "react";
import { useIdioma } from "@/components/IdiomaProvider";
import { useGameState } from "@/components/GameStateProvider";
import { createClient } from "@/lib/supabase/client";
import {
  fetchReyesClasificacion,
  fetchReyesPlantilla,
  type FilaReyes,
  type PlantillaAjena,
  type ReyesEstado,
} from "@/lib/supabase/reyesQueries";
import { puntosAjedrez } from "@/lib/reyes";

export default function ClasificacionReyes({ estado, cerrada }: { estado: ReyesEstado; cerrada: boolean }) {
  const { t } = useIdioma();
  const c = t.reyes.clasificacion;
  const supabase = useMemo(() => createClient(), []);
  // Liga activa: en una privada solo se ven sus miembros (0156).
  const { equipo, cargando } = useGameState();
  const ligaId = cargando ? null : equipo.leagueId || null;
  const [filas, setFilas] = useState<FilaReyes[] | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [plantilla, setPlantilla] = useState<PlantillaAjena | { mensaje: string } | null | undefined>(undefined);

  useEffect(() => {
    // Hasta saber la liga no se pide nada: si no, se vería un momento la general.
    if (cargando) return;
    let vigente = true;
    fetchReyesClasificacion(supabase, ligaId).then((f) => {
      if (vigente) setFilas(f);
    });
    return () => {
      vigente = false;
    };
  }, [supabase, estado.rondasJugadas, estado.participantes, cargando, ligaId]);

  async function alternar(userId: string) {
    if (abierto === userId) {
      setAbierto(null);
      return;
    }
    setAbierto(userId);
    setPlantilla(undefined);
    setPlantilla(await fetchReyesPlantilla(supabase, userId, ligaId));
  }

  if (filas === null) return <p className="text-sm text-neutral-500">{c.cargando}</p>;

  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{c.titulo}</h2>
        <span className="text-xs text-neutral-500">
          {c.participantes(filas.filter((f) => f.tienePlantilla).length)}
        </span>
      </div>
      {!cerrada && <p className="mb-3 text-xs text-neutral-500">{c.verCuandoCierre}</p>}
      {filas.length === 0 ? (
        <p className="text-sm text-neutral-500">{c.vacia}</p>
      ) : (
        <ol className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800">
          {filas.map((f) => (
            <li key={f.userId} className={f.esYo ? "bg-gold/10" : ""}>
              <div className="flex items-center gap-3 px-1 py-2 text-sm">
                <span className="w-6 text-center font-bold tabular-nums">{f.posicion}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {f.nombreManager} {f.esYo && <span className="text-xs text-accent">({c.yo})</span>}
                  </span>
                  <span className="block truncate text-xs text-neutral-500">
                    {f.tienePlantilla
                      ? `${f.equipoNombre ? c.juegaCon(f.equipoNombre) : c.soloIndependientes} · ${c.jugadores(f.jugadores)}`
                      : c.sinPlantilla}
                  </span>
                </span>
                <span className={`font-bold tabular-nums ${f.tienePlantilla ? "" : "text-neutral-400"}`}>
                  {puntosAjedrez(f.puntos)}
                </span>
                {f.tienePlantilla && (cerrada || f.esYo) && (
                  <button
                    type="button"
                    onClick={() => alternar(f.userId)}
                    className="shrink-0 text-xs font-semibold text-accent hover:underline"
                  >
                    {abierto === f.userId ? c.ocultar : c.ver}
                  </button>
                )}
              </div>
              {abierto === f.userId && (
                <div className="px-1 pb-3">
                  {plantilla === undefined ? (
                    <p className="text-xs text-neutral-500">{c.cargando}</p>
                  ) : plantilla === null ? (
                    <p className="text-xs text-neutral-500">{c.noDisponible}</p>
                  ) : "mensaje" in plantilla ? (
                    <p className="text-xs text-neutral-500">{plantilla.mensaje}</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-xs">
                      {plantilla.jugadores.map((j) => (
                        <li key={j.id} className="flex justify-between gap-2">
                          <span className="truncate">
                            {j.nombre}
                            {j.id === plantilla.capitanId && ` (${c.capitan})`}
                            {j.sexo === "F" && " ×2"}
                          </span>
                          <span className="font-semibold tabular-nums">{puntosAjedrez(j.puntos)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-xs text-neutral-500">{c.desempate}</p>
    </section>
  );
}
