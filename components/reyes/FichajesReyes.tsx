"use client";

import TituloJugador from "./TituloJugador";
import { useMemo, useState } from "react";
import { useIdioma } from "@/components/IdiomaProvider";
import type { ReyesEstado, ReyesJugador } from "@/lib/supabase/reyesQueries";
import { precioTexto } from "@/lib/reyes";
import Insignia from "./Insignia";
import BarraPlantillaReyes from "./BarraPlantillaReyes";
import { SIN_ELEGIR, SIN_EQUIPO, type BorradorReyes } from "./useBorradorReyes";

type Orden = "precioDesc" | "precioAsc" | "eloDesc" | "eloAsc" | "nombre";
type Filtro = "todos" | "equipo" | "sin";

const POR_PAGINA = 20;

const claseSelect =
  "rounded-lg border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900";

function iniciales(nombre: string): string {
  return nombre
    .replace(/,/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
}

// Subpestaña "Fichajes": primero se elige equipo (cuadrados grandes) y luego se ficha desde una
// lista con buscador, filtros y paginación, con el mismo estilo que el Mercado.
export default function FichajesReyes({
  estado,
  cerrada,
  b,
  onIrAMiPlantilla,
}: {
  estado: ReyesEstado;
  cerrada: boolean;
  b: BorradorReyes;
  onIrAMiPlantilla: () => void;
}) {
  const { t, locale } = useIdioma();
  const p = t.reyes.plantilla;
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("precioDesc");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [soloMujeres, setSoloMujeres] = useState(false);
  const [soloAsequibles, setSoloAsequibles] = useState(false);
  const [visibles, setVisibles] = useState(POR_PAGINA);

  const nombreEquipo = (id: string | null) =>
    id ? (estado.equipos.find((e) => e.id === id)?.nombre ?? "") : t.reyes.info.sinEquipo;

  // Los «Jugador externo» no salen en el mercado ni cuentan en los cuadros de equipo (0163).
  const fichables = useMemo(() => estado.jugadores.filter((j) => !j.externo), [estado.jugadores]);
  const independientes = fichables.filter((j) => j.equipoId === null).length;

  const lista = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const qn = sinTildes(q);
    const res = fichables.filter((j) => {
      // Solo se puede fichar a los del equipo elegido y a los independientes.
      if (!(j.equipoId === null || (b.equipoId !== null && j.equipoId === b.equipoId))) return false;
      if (filtro === "equipo" && j.equipoId === null) return false;
      if (filtro === "sin" && j.equipoId !== null) return false;
      if (soloMujeres && j.sexo !== "F") return false;
      if (soloAsequibles && !b.elegidos.includes(j.id) && j.precio > b.restante + 1e-9) return false;
      if (qn && !sinTildes(`${j.nombre} ${j.club ?? ""}`).includes(qn)) return false;
      return true;
    });
    const eloDe = (j: ReyesJugador) => j.elo ?? 0;
    res.sort((a, c) => {
      switch (orden) {
        case "precioAsc":
          return a.precio - c.precio || a.nombre.localeCompare(c.nombre, locale);
        case "eloDesc":
          return eloDe(c) - eloDe(a) || a.nombre.localeCompare(c.nombre, locale);
        case "eloAsc":
          return eloDe(a) - eloDe(c) || a.nombre.localeCompare(c.nombre, locale);
        case "nombre":
          return a.nombre.localeCompare(c.nombre, locale);
        default:
          return c.precio - a.precio || a.nombre.localeCompare(c.nombre, locale);
      }
    });
    return res;
  }, [fichables, b.equipoId, b.elegidos, b.restante, busqueda, orden, filtro, soloMujeres, soloAsequibles, locale]);

  // Cualquier cambio de filtro vuelve a la primera página.
  const cambiar = (fn: () => void) => {
    fn();
    setVisibles(POR_PAGINA);
  };

  if (cerrada) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <p className="text-sm text-neutral-500">{p.cerradaAviso}</p>
        <button type="button" onClick={onIrAMiPlantilla} className="text-sm font-semibold text-accent hover:underline">
          {p.irAMiPlantilla}
        </button>
      </section>
    );
  }

  const cuadro = (id: string, nombre: string, sub: string, extra?: string) => {
    const activo = b.equipo === id;
    return (
      <button
        key={id}
        type="button"
        role="radio"
        aria-checked={activo}
        onClick={() => b.cambiarEquipo(id)}
        className={`flex min-h-[7rem] flex-col justify-between rounded-xl border-2 p-3 text-left transition-colors ${
          activo
            ? "border-gold bg-gold/15 shadow-sm"
            : "border-neutral-200 hover:border-accent dark:border-neutral-700"
        }`}
      >
        <span className="text-base font-bold leading-tight">{nombre}</span>
        <span className="mt-2 flex flex-col gap-1">
          <span className="text-xs text-neutral-500">{sub}</span>
          <span className="flex flex-wrap gap-1">
            {extra && <Insignia>{extra}</Insignia>}
            {activo && <Insignia>{p.equipoElegido}</Insignia>}
          </span>
        </span>
      </button>
    );
  };

  const equipos = estado.equipos.filter((e) => e.jugadores > 0);

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{p.equipoTitulo}</h2>
        <p className="mb-3 mt-1 text-xs text-neutral-500">{p.equipoAyuda}</p>
        <div role="radiogroup" aria-label={p.equipoTitulo} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {equipos.map((e) => cuadro(e.id, e.nombre, p.equipoJugadores(fichables.filter((j) => j.equipoId === e.id).length), e.premio ? p.equipoOpta : undefined))}
          {cuadro(SIN_EQUIPO, p.equipoSin, `${p.equipoSinAyuda} · ${p.equipoJugadores(independientes)}`)}
        </div>
      </section>

      {b.equipo === SIN_ELEGIR ? (
        <p className="rounded-xl border border-dashed border-neutral-300 p-4 text-center text-sm text-neutral-500 dark:border-neutral-700">
          {p.elegirEquipoPrimero}
        </p>
      ) : (
        <>
          <BarraPlantillaReyes estado={estado} b={b} />

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{p.jugadoresTitulo}</h2>
            <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
              {p.maxJugadorasAviso(estado.maxJugadoras)}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="search"
                value={busqueda}
                onChange={(e) => cambiar(() => setBusqueda(e.target.value))}
                placeholder={p.buscar}
                aria-label={p.buscar}
                className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900"
              />
              <select
                value={orden}
                aria-label={p.ordenarAria}
                onChange={(e) => cambiar(() => setOrden(e.target.value as Orden))}
                className={claseSelect}
              >
                <option value="precioDesc">{p.orden.precioDesc}</option>
                <option value="precioAsc">{p.orden.precioAsc}</option>
                <option value="eloDesc">{p.orden.eloDesc}</option>
                <option value="eloAsc">{p.orden.eloAsc}</option>
                <option value="nombre">{p.orden.nombre}</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filtro}
                onChange={(e) => cambiar(() => setFiltro(e.target.value as Filtro))}
                className={claseSelect}
              >
                <option value="todos">{p.filtros.todos}</option>
                {b.equipoId !== null && <option value="equipo">{p.filtros.equipo}</option>}
                <option value="sin">{p.filtros.sin}</option>
              </select>
              <label className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
                <input
                  type="checkbox"
                  checked={soloMujeres}
                  onChange={(e) => cambiar(() => setSoloMujeres(e.target.checked))}
                />
                {p.filtros.jugadoras}
              </label>
              <label className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
                <input
                  type="checkbox"
                  checked={soloAsequibles}
                  onChange={(e) => cambiar(() => setSoloAsequibles(e.target.checked))}
                />
                {p.filtros.asequibles}
              </label>
            </div>

            {lista.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">{p.vacio}</p>}

            <div className="flex flex-col gap-2">
              {lista.slice(0, visibles).map((j) => {
                const dentro = b.elegidos.includes(j.id);
                const noCabe = !dentro && j.precio > b.restante + 1e-9;
                const sinCupo = !dentro && j.sexo === "F" && b.cupoJugadoras;
                const bloqueado = !dentro && (b.lleno || noCabe || sinCupo);
                return (
                  <div
                    key={j.id}
                    className={`flex items-center gap-3 rounded-xl border p-3 ${
                      dentro ? "border-green-300 bg-green-50/50 dark:border-green-800 dark:bg-green-900/10" : "border-neutral-200 dark:border-neutral-800"
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-semibold dark:bg-neutral-800">
                      {iniciales(j.nombre)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {j.nombre} <TituloJugador titulo={j.titulo} />{" "}
                        {j.sexo === "F" && <Insignia titulo={p.jugadora}>×2</Insignia>}
                      </p>
                      <p className="truncate text-xs text-neutral-500">
                        {nombreEquipo(j.equipoId)}
                        {j.club ? ` · ${j.club}` : ""} · {j.elo ? t.reyes.info.elo(j.elo) : t.reyes.info.sinElo}
                      </p>
                      {bloqueado && <p className="text-xs text-red-600 dark:text-red-400">{b.lleno ? p.lleno : sinCupo ? p.limiteJugadoras(estado.maxJugadoras) : p.noCabe}</p>}
                      {dentro && <p className="text-xs text-green-700 dark:text-green-400">{p.enPlantilla}</p>}
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
                      {t.reyes.info.precio(precioTexto(j.precio, locale))}
                    </p>
                    <button
                      type="button"
                      onClick={() => b.alternar(j)}
                      disabled={bloqueado}
                      aria-label={dentro ? p.quitarAria(j.nombre) : p.ficharAria(j.nombre)}
                      className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                        dentro ? "border border-neutral-300 dark:border-neutral-700" : "bg-accent text-white"
                      }`}
                    >
                      {dentro ? p.quitar : p.fichar}
                    </button>
                  </div>
                );
              })}
            </div>

            {lista.length > visibles && (
              <button
                type="button"
                onClick={() => setVisibles((v) => v + POR_PAGINA)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium dark:border-neutral-700"
              >
                {p.mostrarMas(lista.length - visibles)}
              </button>
            )}

            <button type="button" onClick={onIrAMiPlantilla} className="self-start text-sm font-semibold text-accent hover:underline">
              {p.irAMiPlantilla}
            </button>
          </section>
        </>
      )}
    </div>
  );
}
