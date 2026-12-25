"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { pedirLigaEquipos } from "@/lib/importador/cliente";
import type { CompeticionKirolak } from "@/lib/importador/kirolak";
import { adminLigaEquiposImportar } from "@/lib/supabase/ligaEquiposQueries";

const urlDivision = (cat: number) =>
  `https://kirolak.gipuzkoa.eus/es/competiciones.asp?deporte=todos&deportetmp=ajedrez&qref=33&qcat=${cat}`;
// Códigos de Kirolak (qcat) de las cuatro divisiones de la Liga Gipuzkoana 2027.
const DIVISIONES = [
  { cat: 182, nombre: "Preferente" },
  { cat: 155, nombre: "Primera" },
  { cat: 157, nombre: "Segunda" },
  { cat: 158, nombre: "Tercera" },
];
const BOTON =
  "rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50";

const fechaCorta = (f: string | null) => (f ? f.split("-").reverse().join("/") : "—");

// Liga por equipos 2027: lee de Kirolak (Preferente, Primera, Segunda y Tercera) equipos,
// emparejamientos y marcadores de cada jornada.
// Nada se guarda sin pulsar "Guardar". Reimportar es seguro: actualiza lo que haya cambiado.
export default function AdminLigaEquiposPage() {
  const [datos, setDatos] = useState<Record<number, CompeticionKirolak>>({});
  const [activa, setActiva] = useState(DIVISIONES[0].cat);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  async function leer() {
    setCargando(true);
    setMensaje(null);
    setDatos({});
    const leidas: Record<number, CompeticionKirolak> = {};
    const fallos: string[] = [];
    // Una división detrás de otra (pocas peticiones a Kirolak).
    for (const d of DIVISIONES) {
      const r = await pedirLigaEquipos(urlDivision(d.cat));
      if (r.ok) leidas[d.cat] = r.datos;
      else fallos.push(`${d.nombre}: ${r.mensaje}`);
    }
    setDatos(leidas);
    setCargando(false);
    if (fallos.length > 0) setMensaje({ tipo: "error", texto: fallos.join(" · ") });
  }

  async function guardar() {
    setGuardando(true);
    const supabase = createClient();
    let equipos = 0;
    let encuentros = 0;
    let jugados = 0;
    const fallos: string[] = [];
    for (const d of DIVISIONES) {
      const comp = datos[d.cat];
      if (!comp) continue;
      const r = await adminLigaEquiposImportar(supabase, comp);
      if (r.ok) {
        equipos += r.resumen.equipos;
        encuentros += r.resumen.encuentros;
        jugados += r.resumen.jugados;
      } else {
        fallos.push(
          `${d.nombre}: ${r.mensaje.includes("admin_liga_eq_importar") ? "falta aplicar la migración 0160" : r.mensaje}`
        );
      }
    }
    setGuardando(false);
    setMensaje(
      fallos.length > 0
        ? { tipo: "error", texto: fallos.join(" · ") }
        : { tipo: "ok", texto: `Guardado: ${equipos} equipos, ${encuentros} encuentros (${jugados} con resultado).` }
    );
  }

  const hayDatos = Object.keys(datos).length > 0;
  const datosActiva = datos[activa] ?? null;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 className="text-base font-semibold">Liga por equipos · Kirolak</h2>
        <p className="mb-3 mt-0.5 text-xs text-neutral-500">
          Lee equipos, emparejamientos y marcador de cada encuentro. Los jugadores (orden de fuerza)
          y las alineaciones de cada ronda se cargan en pasos aparte.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={BOTON} onClick={leer} disabled={cargando}>
            {cargando ? "Leyendo las 4 divisiones…" : "Leer las 4 divisiones de Kirolak"}
          </button>
          {hayDatos && (
            <button className={BOTON} onClick={guardar} disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar en la base de datos"}
            </button>
          )}
        </div>
        {mensaje && (
          <p
            className={`mt-3 text-sm ${
              mensaje.tipo === "ok" ? "text-green-700 dark:text-green-400" : "text-red-600"
            }`}
          >
            {mensaje.texto}
          </p>
        )}
        {hayDatos && (
          <div className="mt-4 flex flex-wrap gap-2">
            {DIVISIONES.map((d) => (
              <button
                key={d.cat}
                onClick={() => setActiva(d.cat)}
                disabled={!datos[d.cat]}
                className={`rounded-full border px-3 py-1 text-xs font-medium disabled:opacity-40 ${
                  activa === d.cat
                    ? "border-accent bg-accent text-white"
                    : "border-neutral-300 dark:border-neutral-700"
                }`}
              >
                {d.nombre}
              </button>
            ))}
          </div>
        )}
        {datosActiva?.avisos.map((a) => (
          <p key={a} className="mt-2 text-xs text-amber-600 dark:text-amber-400">
            {a}
          </p>
        ))}
      </section>

      {datosActiva?.grupos.map((g) => {
        const jornadas = [...new Set(g.encuentros.map((e) => e.jornada))].sort((a, b) => a - b);
        return (
          <section key={g.grupo} className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
            <h3 className="text-sm font-semibold">
              {g.nombre} · {g.equipos.length} equipos
            </h3>
            <div className="mt-3 space-y-3">
              {jornadas.map((j) => {
                const enc = g.encuentros.filter((e) => e.jornada === j);
                return (
                  <div key={j}>
                    <p className="text-xs font-medium text-neutral-500">
                      Jornada {j} · {fechaCorta(enc[0].fecha)}
                    </p>
                    <ul className="mt-1 text-sm">
                      {enc.map((e) => (
                        <li key={e.local.kirolakId} className="flex gap-2">
                          <span className="w-2/5 text-right">{e.local.nombre}</span>
                          <span className="w-12 text-center tabular-nums text-neutral-500">
                            {e.puntosLocal === null ? "-" : `${e.puntosLocal} - ${e.puntosVisitante}`}
                          </span>
                          <span className="w-2/5">{e.visitante.nombre}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
