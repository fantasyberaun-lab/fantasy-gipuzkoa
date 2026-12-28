"use client";

import { useIdioma } from "@/components/IdiomaProvider";
import { precioTexto } from "@/lib/reyes";
import type { ReyesEstado } from "@/lib/supabase/reyesQueries";
import type { BorradorReyes } from "./useBorradorReyes";

// Resumen fijo (jugadores, presupuesto) con el botón de guardar. Sale en "Fichajes" y "Mi plantilla".
export default function BarraPlantillaReyes({ estado, b }: { estado: ReyesEstado; b: BorradorReyes }) {
  const { t, locale } = useIdioma();
  const p = t.reyes.plantilla;
  return (
    <section className="sticky top-0 z-10 flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white/95 p-3 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">{p.resumen(b.elegidos.length, estado.maxJugadores)}</span>
        <span className={b.jugadoras > estado.maxJugadoras ? "font-semibold text-red-600" : "font-semibold"}>
          {p.resumenJugadoras(b.jugadoras, estado.maxJugadoras)}
        </span>
        <span className={b.restante < 0 ? "font-semibold text-red-600" : "font-semibold"}>
          {p.presupuesto(precioTexto(b.gastado, locale), precioTexto(estado.presupuesto, locale))}
        </span>
        <span className="text-xs text-neutral-500">{p.restante(precioTexto(b.restante, locale))}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${Math.min(100, (b.gastado / estado.presupuesto) * 100)}%` }}
        />
      </div>
      {b.msg && (
        <p
          role="status"
          className={`rounded-lg px-3 py-2 text-sm ${
            b.msg.ok
              ? "bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-300"
              : "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300"
          }`}
        >
          {b.msg.texto}
        </p>
      )}
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-xs text-neutral-500">
          {b.sucio ? p.cambiosSinGuardar : estado.mi.tiene ? p.yaGuardada : ""}
        </p>
        <button
          type="button"
          onClick={b.guardar}
          disabled={b.guardando || !b.sucio}
          className="shrink-0 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {b.guardando ? p.guardando : p.guardar}
        </button>
      </div>
    </section>
  );
}
