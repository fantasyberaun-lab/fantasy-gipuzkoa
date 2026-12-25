"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { gameConfig } from "@/lib/gameConfig";
import { useReglasJuego } from "@/lib/reglasJuego";
import { useT } from "@/components/IdiomaProvider";

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="font-display text-base font-semibold">{titulo}</h3>
      <div className="mt-1.5 space-y-2 text-sm text-neutral-600 dark:text-neutral-300">
        {children}
      </div>
    </section>
  );
}

// Pinta en negrita lo que va entre **dobles asteriscos**.
function negritas(texto: string): ReactNode {
  return texto.split("**").map((trozo, i) =>
    i % 2 === 1 ? (
      <span key={i} className="font-medium">
        {trozo}
      </span>
    ) : (
      trozo
    )
  );
}

function Fila({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-neutral-200 py-1 last:border-0 dark:border-neutral-800">
      <span>{a}</span>
      <span className="font-medium text-neutral-800 dark:text-neutral-100">{b}</span>
    </div>
  );
}

// Botón "i" de la cabecera + ventana con las reglas del juego.
export default function InfoReglasButton({ onDark = false }: { onDark?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [pestana, setPestana] = useState<"individual" | "equipos" | "reyes">("individual");
  const t = useT();
  const r = t.reglas;

  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  const estilo = onDark
    ? "border-white/25 text-white/80 hover:border-gold hover:text-gold"
    : "border-neutral-300 text-neutral-600 hover:border-accent hover:text-accent dark:border-neutral-700 dark:text-neutral-300";

  const reglasJ = useReglasJuego();
  const mult = reglasJ.capitanMultiplicador;
  const pctBlindaje = Math.round(reglasJ.blindajePorcentaje * 100);
  const pctClausula = Math.round(reglasJ.clausulaPorcentaje * 100);
  const multClausula = reglasJ.multiplicadorSubida;

  return (
    <>
      <button
        onClick={() => setAbierto(true)}
        aria-label={r.titulo}
        title={r.titulo}
        className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${estilo}`}
      >
        <svg
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
      </button>

      {abierto &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
            <div className="absolute inset-0 bg-black/40" onClick={() => setAbierto(false)} />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={r.titulo}
              className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-neutral-900 shadow-xl dark:bg-neutral-900 dark:text-neutral-100 sm:rounded-2xl sm:pb-5"
            >
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-neutral-300 dark:bg-neutral-700 sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-xl font-semibold">{r.titulo}</h2>
                <button
                  onClick={() => setAbierto(false)}
                  aria-label={t.comun.cerrar}
                  className="-mr-1 -mt-1 rounded-full p-1.5 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>

              <div className="mt-4 flex gap-1.5 overflow-x-auto" role="tablist">
                {(
                  [
                    ["individual", r.pestanaIndividual],
                    ["equipos", r.pestanaEquipos],
                    ["reyes", r.pestanaReyes],
                  ] as const
                ).map(([clave, texto]) => (
                  <button
                    key={clave}
                    role="tab"
                    aria-selected={pestana === clave}
                    onClick={() => setPestana(clave)}
                    className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium ${
                      pestana === clave
                        ? "border-accent bg-accent text-white"
                        : "border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-300"
                    }`}
                  >
                    {texto}
                  </button>
                ))}
              </div>

              <h3 className="mt-5 font-display text-lg font-semibold">
                {pestana === "individual"
                  ? r.pestanaIndividual
                  : pestana === "equipos"
                    ? r.pestanaEquipos
                    : r.pestanaReyes}
              </h3>

              {pestana === "individual" && (
                <>
              <Seccion titulo={r.puntosTitulo}>
                <p>{r.puntosIntro}</p>
                <div className="rounded-lg bg-neutral-50 px-3 py-1 dark:bg-neutral-800/60">
                  <div className="flex justify-between gap-3 border-b border-neutral-200 py-1 text-xs text-neutral-500 dark:border-neutral-700">
                    <span>{r.tablaDiferencia}</span>
                    <span>{r.tablaResultados}</span>
                  </div>
                  <Fila a={r.tramo1} b="3 · 1 · 0" />
                  <Fila a={r.tramo2} b="4 · 2 · 0" />
                  <Fila a={r.tramo3} b="5 · 3 · 0" />
                  <Fila a={r.tramo4} b="7 · 4 · 0" />
                  <Fila a={r.tramo5} b="9 · 5 · 0" />
                </div>
                <p>{negritas(r.bonus)}</p>
                <p>{negritas(r.descanso(gameConfig.puntosPorDescanso))}</p>
                <p>{negritas(r.finDeSemana)}</p>
                <p>{negritas(r.unTorneo)}</p>
                <p>{r.limite(reglasJ.maxTitularesPorTorneo)}</p>
                <p>{negritas(r.automatico(reglasJ.maxTitulares))}</p>
              </Seccion>

              <Seccion titulo={r.mercadoTitulo}>
                <p>{r.mercado(reglasJ.horasMercado)}</p>
                <p>{negritas(r.pujasOcultas)}</p>
                <p>{negritas(r.ventaMaquina)}</p>
              </Seccion>

              <Seccion titulo={r.capitanTitulo}>
                <p>{negritas(r.capitan(mult))}</p>
                <p>{r.capitanUnico}</p>
              </Seccion>

              <Seccion titulo={r.clausulazosTitulo}>
                <p>{r.clausula(pctClausula)}</p>
                <p>{negritas(r.subirClausula(multClausula))}</p>
                <p>{negritas(r.candado)}</p>
                <p>{negritas(r.cierre)}</p>
                <p>{r.sinClausulazosPublica}</p>
              </Seccion>

              <Seccion titulo={r.blindajeTitulo}>
                <p>{r.blindaje(pctBlindaje)}</p>
                <p>{r.blindajeUno}</p>
              </Seccion>
                </>
              )}

              {pestana === "equipos" && (
                <>
                  <Seccion titulo={r.equiposTitulo}>
                    <p>{r.equiposIntro}</p>
                  </Seccion>

                  <Seccion titulo={r.equiposArmarTitulo}>
                    <p>{r.equiposArmar}</p>
                    <p>{negritas(r.equiposMaxEquipo)}</p>
                  </Seccion>

                  <Seccion titulo={r.equiposSabadoTitulo}>
                    <p>{negritas(r.equiposJuega)}</p>
                    <p>{negritas(r.equiposSuplente)}</p>
                    <p>{negritas(r.equiposIgualador)}</p>
                    <p>{r.equiposConclusion}</p>
                  </Seccion>

                  <Seccion titulo={r.equiposBonusTitulo}>
                    <p>{r.equiposBonusIntro}</p>
                    <div className="rounded-lg bg-neutral-50 px-3 py-1 dark:bg-neutral-800/60">
                      <Fila a={r.equiposBonusGoleada} b="+3" />
                      <Fila a={r.equiposBonusVictoria} b="+2" />
                      <Fila a={r.equiposBonusEmpate} b="+1" />
                    </div>
                    <p>{r.equiposCapitan}</p>
                    <p className="text-xs text-neutral-500">{r.equiposPendiente}</p>
                  </Seccion>
                </>
              )}

              {pestana === "reyes" && (
                <>
                  <Seccion titulo={r.reyesTitulo}>
                    <p>{r.reyesIntro}</p>
                    <p>{negritas(r.reyesEquipo)}</p>
                    <p>{negritas(r.reyesPresupuesto)}</p>
                    <p>{negritas(r.reyesPuntos)}</p>
                    <p>{r.reyesTope}</p>
                    <p>{negritas(r.reyesCierre)}</p>
                    <p>{r.reyesClasificacion}</p>
                    <p>{r.reyesPremioEquipos}</p>
                  </Seccion>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
