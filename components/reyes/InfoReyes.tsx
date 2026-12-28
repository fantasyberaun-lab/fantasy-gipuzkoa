"use client";

import TituloJugador from "./TituloJugador";
import { useEffect, useMemo, useState } from "react";
import { useIdioma } from "@/components/IdiomaProvider";
import { createClient } from "@/lib/supabase/client";
import {
  fetchReyesClasificacionEquipos,
  type FilaEquipoReyes,
  type ReyesEstado,
} from "@/lib/supabase/reyesQueries";
import { precioTexto, puntosAjedrez } from "@/lib/reyes";

function Tarjeta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-500">{titulo}</h2>
      {children}
    </section>
  );
}

// Información del torneo, estrellas y clasificación por equipos del torneo real.
export default function InfoReyes({
  estado,
  onVerFichajes,
}: {
  estado: ReyesEstado;
  onVerFichajes: () => void;
}) {
  const { t, locale } = useIdioma();
  const r = t.reyes.info;
  const supabase = useMemo(() => createClient(), []);
  const [equipos, setEquipos] = useState<FilaEquipoReyes[] | null>(null);

  useEffect(() => {
    fetchReyesClasificacionEquipos(supabase).then(setEquipos);
  }, [supabase, estado.rondasJugadas]);

  const estrellas = estado.jugadores.filter((j) => j.destacado);
  const nombreEquipo = (id: string | null) =>
    id ? (estado.equipos.find((e) => e.id === id)?.nombre ?? r.sinEquipo) : r.sinEquipo;

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl bg-brand-950 p-4 text-white">
        <h2 className="text-base font-bold">{r.introTitulo}</h2>
        <p className="mt-1 text-sm text-white/80">{r.intro}</p>
      </section>

      {estrellas.length > 0 && (
      <Tarjeta titulo={r.estrellasTitulo}>
        <p className="mb-3 text-sm text-neutral-500">{r.estrellasIntro}</p>
        {(
          <ul className="grid gap-3 sm:grid-cols-2">
            {estrellas.map((j) => (
              <li
                key={j.id}
                className="flex flex-col gap-1 rounded-lg border border-accent/30 bg-accent/10 p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">
                    {j.nombre} <TituloJugador titulo={j.titulo} />
                  </span>
                  <span className="shrink-0 text-xs font-medium text-neutral-600 dark:text-neutral-300">
                    {j.elo ? r.elo(j.elo) : r.sinElo}
                  </span>
                </div>
                <p className="text-xs text-neutral-500">
                  {nombreEquipo(j.equipoId)} · {r.precio(precioTexto(j.precio, locale))}
                  {j.sexo === "F" && ` · ${t.reyes.plantilla.jugadora}`}
                </p>
                {j.destacadoTexto && <p className="text-sm">{j.destacadoTexto}</p>}
                {j.base > 0 && (
                  <p className="text-xs font-medium">
                    {puntosAjedrez(j.base)} / {estado.rondasJugadas}
                  </p>
                )}
                <button
                  type="button"
                  onClick={onVerFichajes}
                  className="mt-1 self-start text-xs font-semibold text-accent hover:underline"
                >
                  {r.ficharEstrella}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
      )}

      <Tarjeta titulo={r.equiposTitulo}>
        <p className="text-sm">{r.equipos}</p>
        <h3 className="mb-2 mt-4 text-sm font-semibold">{r.clasificacionEquiposTitulo}</h3>
        {equipos === null ? null : equipos.length === 0 ? (
          <p className="text-sm text-neutral-500">{r.clasificacionEquiposVacia}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {equipos.map((e) => (
              <li key={e.equipoId} className="flex items-center gap-3 py-2">
                <span className="w-6 text-center font-bold tabular-nums">{e.posicion}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.nombre}</span>
                  <span className="block text-xs text-neutral-500">
                    {r.integrantes(e.integrantes)} · {e.premio ? r.optaPremio : r.noOptaPremio}
                  </span>
                </span>
                <span className="font-bold tabular-nums">{puntosAjedrez(e.puntos)}</span>
              </li>
            ))}
          </ol>
        )}
      </Tarjeta>

      <Tarjeta titulo={r.reglasTitulo}>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
          <li>{r.reglas.equipo}</li>
          <li>{r.reglas.puntos}</li>
          <li>{r.reglas.mujeres(estado.capitanMult)}</li>
          <li className="font-semibold">{r.reglas.maxJugadoras(estado.maxJugadoras)}</li>
          <li>{r.reglas.capitan(estado.capitanMult)}</li>
          <li>{r.reglas.tope(estado.topeJugador)}</li>
          <li>{r.reglas.limite(estado.maxJugadores, precioTexto(estado.presupuesto, locale))}</li>
          <li>{r.reglas.cierre}</li>
        </ul>
      </Tarjeta>
    </div>
  );
}
