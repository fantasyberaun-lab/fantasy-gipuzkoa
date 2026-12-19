"use client";

import Link from "next/link";
import { useIdioma } from "@/components/IdiomaProvider";
import { useReyes } from "@/components/ReyesProvider";
import { URL_CHESS_RESULTS_REYES } from "@/lib/reyes";

// Ficha del V Open Activo de Reyes para la sección Torneos (0148): datos del torneo real y acceso
// al Fantasy. Solo se pinta mientras el evento está activo.
export default function DatosTorneoReyes() {
  const { t } = useIdioma();
  const { activo } = useReyes();
  const r = t.reyes.info;
  if (!activo) return null;

  const datos: [string, string][] = [
    [r.fechaEtiqueta, r.fecha],
    [r.lugarEtiqueta, r.lugar],
    [r.ritmoEtiqueta, r.ritmo],
    [r.sistemaEtiqueta, r.sistema],
    [r.horarioEtiqueta, r.horario],
    [r.premiosEtiqueta, r.premios],
    [r.inscripcionEtiqueta, r.inscripcion],
  ];

  return (
    <section className="rounded-xl border-2 border-gold/60 bg-gold/5 p-4">
      <h2 className="text-base font-semibold">{t.reyes.titulo}</h2>
      <p className="text-xs text-neutral-500">{t.reyes.subtitulo}</p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
        {datos.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-semibold text-neutral-500">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          href="/reyes"
          className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white"
        >
          {r.jugarFantasy}
        </Link>
        <a
          href={URL_CHESS_RESULTS_REYES}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-semibold text-accent hover:underline"
        >
          {r.verChessResults} ↗
        </a>
      </div>
      <p className="mt-2 text-xs text-neutral-500">{r.jugarFantasyAyuda}</p>
    </section>
  );
}
