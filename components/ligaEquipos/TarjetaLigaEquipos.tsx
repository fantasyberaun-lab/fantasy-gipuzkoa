"use client";

import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useDatosCacheados } from "@/lib/useDatosCacheados";
import { useIdioma } from "@/components/IdiomaProvider";
import { fetchLigaEquipos } from "@/lib/supabase/ligaEquiposQueries";
import { FECHA_FIN_LIGA, FECHA_INICIO_LIGA } from "@/lib/ligaEquipos";
import { formatearFecha } from "@/lib/torneos";

// Ficha de la Liga Gipuzkoana por equipos para la sección Torneos (0160), con el mismo formato que la
// de Reyes: datos generales y acceso al calendario y resultados (que solo sale cuando el administrador
// ya ha cargado el calendario de Kirolak).
export default function TarjetaLigaEquipos() {
  const { t, locale } = useIdioma();
  const tt = t.torneos;
  const { datos } = useDatosCacheados("liga-equipos", () => fetchLigaEquipos(createClient()));
  const hayCalendario = !!datos && datos.length > 0;

  const filas: [string, string][] = [
    [
      tt.ligaFechasEtiqueta,
      `${formatearFecha(FECHA_INICIO_LIGA, locale)} – ${formatearFecha(FECHA_FIN_LIGA, locale)}`,
    ],
    [tt.ligaRitmoEtiqueta, tt.ligaRitmo],
  ];

  return (
    <section className="rounded-xl border-2 border-gold/60 bg-gold/5 p-4">
      <h2 className="text-base font-semibold">{tt.ligaTitulo}</h2>
      <p className="text-xs text-neutral-500">{tt.ligaSubtitulo}</p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
        {filas.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-semibold text-neutral-500">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {hayCalendario && (
        <div className="mt-4">
          <Link
            href="/torneos/liga-equipos"
            className="inline-block rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white"
          >
            {tt.ligaVer}
          </Link>
        </div>
      )}
    </section>
  );
}
