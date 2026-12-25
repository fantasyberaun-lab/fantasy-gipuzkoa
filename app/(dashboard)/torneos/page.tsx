"use client";

import Link from "next/link";
import { useDatosCacheados } from "@/lib/useDatosCacheados";
import { createClient } from "@/lib/supabase/client";
import { useIdioma } from "@/components/IdiomaProvider";
import { fetchTorneos } from "@/lib/supabase/torneosQueries";
import DatosTorneoReyes from "@/components/reyes/DatosTorneoReyes";
import TarjetaLigaEquipos from "@/components/ligaEquipos/TarjetaLigaEquipos";
import { estadoTorneo, ordenarTorneos, rangoFechas, type Torneo } from "@/lib/torneos";

// Listado de torneos para los managers: SOLO LECTURA. Crear, editar o borrar
// torneos (y sus jornadas) es cosa del panel de administración (/admin/torneos),
// que además queda protegido por el middleware y por RLS (es_root()).
export default function TorneosPage() {
  const supabase = createClient();
  const { t: textos, locale } = useIdioma();
  const tt = textos.torneos;
  const { datos, cargando } = useDatosCacheados("torneos", async () =>
    ordenarTorneos(await fetchTorneos(supabase))
  );
  const torneos: Torneo[] = datos ?? [];

  if (cargando) {
    return <p className="text-sm text-neutral-500">{tt.cargando}</p>;
  }

  if (torneos.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <DatosTorneoReyes />
        <TarjetaLigaEquipos />
        <p className="py-6 text-center text-sm text-neutral-500">
          {tt.vacio}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <DatosTorneoReyes />
      <TarjetaLigaEquipos />
      <p className="text-sm text-neutral-500">
        {tt.intro}
      </p>
      <ul className="flex flex-col gap-3">
        {torneos.map((t) => {
          const estado = estadoTorneo(t);
          const fechas = rangoFechas(t, locale);
          return (
            <li key={t.id}>
              <Link
                href={`/torneos/${t.id}`}
                className="flex flex-col gap-1.5 rounded-xl border border-neutral-200 p-4 transition-colors hover:border-accent dark:border-neutral-800"
              >
                <h2 className="text-base font-semibold">{t.nombre}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                  {t.categoria && <span>{tt.categoria(t.categoria)}</span>}
                  {estado && (
                    <span className="rounded-full border border-neutral-300 px-2 py-0.5 dark:border-neutral-700">
                      {tt.estados[estado]}
                    </span>
                  )}
                  {fechas && <span>{fechas}</span>}
                  <span>{tt.jugadores(t.participantes)}</span>
                  <span>{tt.jornadas(t.rondasCreadas, t.numeroRondas)}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
