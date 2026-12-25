"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useDatosCacheados } from "@/lib/useDatosCacheados";
import { useIdioma } from "@/components/IdiomaProvider";
import { fetchLigaEquipos } from "@/lib/supabase/ligaEquiposQueries";
import {
  DIVISIONES_LIGA,
  esEquipoDelClub,
  jornadaInicial,
  jornadasDe,
  type GrupoLiga,
} from "@/lib/ligaEquipos";
import { formatearFecha } from "@/lib/torneos";

const hoyISO = () => new Date().toISOString().slice(0, 10);

function Equipo({ nombre, alineado }: { nombre: string; alineado: "der" | "izq" }) {
  return (
    <span
      className={`min-w-0 flex-1 truncate ${alineado === "der" ? "text-right" : "text-left"} ${
        esEquipoDelClub(nombre) ? "font-semibold text-accent" : ""
      }`}
    >
      {nombre}
    </span>
  );
}

function GrupoVista({ grupo }: { grupo: GrupoLiga }) {
  const { t, locale } = useIdioma();
  const tt = t.torneos;
  const jornadas = jornadasDe(grupo);
  const [elegida, setElegida] = useState<number | null>(null);
  const jornada = elegida ?? jornadaInicial(grupo, hoyISO());
  const encuentros = grupo.encuentros.filter((e) => e.jornada === jornada);
  const fecha = formatearFecha(encuentros[0]?.fecha ?? null, locale);
  // Con número impar de equipos, uno descansa cada jornada.
  const juegan = new Set(encuentros.flatMap((e) => [e.local.id, e.visitante.id]));
  const descansan = grupo.equipos.filter((e) => !juegan.has(e.id));

  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="text-sm font-semibold">
        {grupo.nombre} · {tt.ligaResumen(grupo.equipos.length)}
      </h2>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {jornadas.map((j) => (
          <button
            key={j}
            onClick={() => setElegida(j)}
            className={`h-8 min-w-8 rounded-full border px-2 text-xs font-medium ${
              j === jornada
                ? "border-accent bg-accent text-white"
                : "border-neutral-300 dark:border-neutral-700"
            }`}
          >
            {j}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs font-medium text-neutral-500">
        {tt.jornada(jornada)}
        {fecha ? ` · ${fecha}` : ""}
      </p>
      <ul className="mt-1 flex flex-col gap-1.5 text-sm">
        {encuentros.map((e) => (
          <li key={e.id} className="flex items-center gap-2">
            <Equipo nombre={e.local.nombre} alineado="der" />
            <span className="w-14 shrink-0 text-center tabular-nums text-neutral-500">
              {e.puntosLocal === null ? "-" : `${e.puntosLocal} - ${e.puntosVisitante}`}
            </span>
            <Equipo nombre={e.visitante.nombre} alineado="izq" />
          </li>
        ))}
      </ul>
      {descansan.map((e) => (
        <p key={e.id} className="mt-2 text-xs text-neutral-500">
          {tt.ligaDescansa(e.nombre)}
        </p>
      ))}
    </section>
  );
}

// Calendario y resultados de la Liga Gipuzkoana por equipos: SOLO LECTURA. Los datos los carga
// el administrador desde Admin > Liga equipos (lectura de Kirolak).
export default function LigaEquiposPage() {
  const { t } = useIdioma();
  const tt = t.torneos;
  const { datos, cargando } = useDatosCacheados("liga-equipos", () => fetchLigaEquipos(createClient()));
  const divisiones = useMemo(
    () => DIVISIONES_LIGA.filter((d) => datos?.some((x) => x.cat === d.cat)),
    [datos]
  );
  const [activa, setActiva] = useState<number | null>(null);
  const cat = activa ?? divisiones[0]?.cat ?? null;
  const division = datos?.find((d) => d.cat === cat);

  return (
    <div className="flex flex-col gap-4">
      <Link href="/torneos" className="text-sm text-neutral-500 hover:text-accent">
        {tt.migaTorneos}
      </Link>
      <div>
        <h1 className="text-lg font-semibold">{tt.ligaTitulo}</h1>
        <p className="text-xs text-neutral-500">
          {tt.ligaSubtitulo} {tt.ligaTusEquipos}
        </p>
      </div>

      {cargando && !datos ? (
        <p className="text-sm text-neutral-500">{tt.ligaCargando}</p>
      ) : !division ? (
        <p className="py-6 text-center text-sm text-neutral-500">{tt.ligaSinDatos}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {divisiones.map((d) => (
              <button
                key={d.cat}
                onClick={() => setActiva(d.cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  d.cat === cat
                    ? "border-accent bg-accent text-white"
                    : "border-neutral-300 dark:border-neutral-700"
                }`}
              >
                {tt.ligaDivisiones[d.clave]}
              </button>
            ))}
          </div>
          {division.grupos.map((g) => (
            <GrupoVista key={`${division.cat}-${g.grupo}`} grupo={g} />
          ))}
        </>
      )}
    </div>
  );
}
