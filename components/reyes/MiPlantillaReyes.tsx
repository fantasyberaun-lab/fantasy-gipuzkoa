"use client";

import TituloJugador from "./TituloJugador";
import { useIdioma } from "@/components/IdiomaProvider";
import type { ReyesEstado, ReyesJugador } from "@/lib/supabase/reyesQueries";
import { precioTexto, puntosAjedrez } from "@/lib/reyes";
import Insignia from "./Insignia";
import BarraPlantillaReyes from "./BarraPlantillaReyes";
import type { BorradorReyes } from "./useBorradorReyes";

// Subpestaña "Mi plantilla": tu equipo y tus fichajes, y elegir capitán. Cerradas las plantillas,
// solo se enseña la tuya con sus puntos.
export default function MiPlantillaReyes({
  estado,
  cerrada,
  b,
  onIrAFichajes,
}: {
  estado: ReyesEstado;
  cerrada: boolean;
  b: BorradorReyes;
  onIrAFichajes: () => void;
}) {
  const { t, locale } = useIdioma();
  const p = t.reyes.plantilla;
  const nombreEquipo = (id: string | null) =>
    id ? (estado.equipos.find((e) => e.id === id)?.nombre ?? "") : t.reyes.info.sinEquipo;

  if (cerrada) {
    const mios = estado.mi.jugadores.map((id) => b.porId.get(id)).filter((j): j is ReyesJugador => !!j);
    return (
      <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        {!estado.mi.tiene ? (
          <p className="text-sm text-neutral-500">{p.sinPlantillaCerrada}</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-neutral-500">{p.cerradaAviso}</p>
            <p className="mb-3 text-sm font-semibold">
              {nombreEquipo(estado.mi.equipoId)} · {p.tusPuntos}:{" "}
              <span className="text-accent">{puntosAjedrez(estado.mi.puntos)}</span>
              <span className="ml-2 text-xs font-normal text-neutral-500">
                {p.rondasJugadas(estado.rondasJugadas, estado.rondas)}
              </span>
            </p>
            <ul className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800">
              {mios.map((j) => {
                const esCap = j.id === estado.mi.capitanId;
                const pts = Math.min(
                  estado.topeJugador,
                  j.base * (j.sexo === "F" ? 2 : 1) * (esCap ? estado.capitanMult : 1)
                );
                return (
                  <li key={j.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {j.nombre} <TituloJugador titulo={j.titulo} />{" "}
                      {esCap && <Insignia titulo={t.reyes.clasificacion.capitan}>{p.capitanBadge}</Insignia>}{" "}
                      {j.sexo === "F" && <Insignia titulo={p.jugadora}>×2</Insignia>}
                    </span>
                    <span className="font-bold tabular-nums">{p.ptsJugador(puntosAjedrez(pts))}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <BarraPlantillaReyes estado={estado} b={b} />

      <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{p.miTitulo}</h2>
          {b.equipo !== "" && (
            <span className="text-xs text-neutral-500">
              {p.equipoElegido}: <span className="font-semibold">{b.equipoId ? nombreEquipo(b.equipoId) : p.equipoSin}</span>
            </span>
          )}
        </div>
        <p className="mb-3 text-xs text-neutral-500">{p.capitanAyuda(estado.capitanMult, estado.topeJugador)}</p>
        {b.seleccion.length === 0 ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-neutral-500">{p.miVacia}</p>
            <button type="button" onClick={onIrAFichajes} className="text-sm font-semibold text-accent hover:underline">
              {p.irAFichajes}
            </button>
          </div>
        ) : (
          <>
            <div role="radiogroup" aria-label={p.capitanTitulo} className="flex flex-col gap-2">
              {b.seleccion.map((j) => {
                const activo = b.capitan === j.id;
                return (
                  <div
                    key={j.id}
                    className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2 transition-colors ${
                      activo ? "border-gold bg-gold/15" : "border-neutral-200 dark:border-neutral-700"
                    }`}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={activo}
                      aria-label={p.capitanAria(j.nombre)}
                      onClick={() => b.elegirCapitan(j.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <span className="truncate">{j.nombre}</span>
                        <TituloJugador titulo={j.titulo} />
                        {j.sexo === "F" && <Insignia titulo={p.jugadora}>×2</Insignia>}
                        {activo && <Insignia titulo={p.capitanTitulo}>{p.capitanBadge}</Insignia>}
                      </span>
                      <span className="block text-xs text-neutral-500">
                        {j.elo ? t.reyes.info.elo(j.elo) : t.reyes.info.sinElo} ·{" "}
                        {t.reyes.info.precio(precioTexto(j.precio, locale))}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => b.alternar(j)}
                      aria-label={p.quitarAria(j.nombre)}
                      className="shrink-0 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold dark:border-neutral-700"
                    >
                      {p.quitar}
                    </button>
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={onIrAFichajes} className="mt-3 text-sm font-semibold text-accent hover:underline">
              {p.irAFichajes}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
