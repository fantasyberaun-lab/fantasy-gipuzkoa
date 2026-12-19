"use client";

import Link from "next/link";
import ProximoRivalLinea from "@/components/ProximoRival";
import { useMemo, useState } from "react";
import { useGameState } from "@/components/GameStateProvider";
import { useT } from "@/components/IdiomaProvider";
import HistorialPuntosChart from "@/components/HistorialPuntosChart";
import SelectorTorneo, { juegaTorneo } from "@/components/SelectorTorneo";
import { useReglasJuego } from "@/lib/reglasJuego";
import { redondear2 } from "@/lib/saldo";
import { categoriaVisible, sinTildes } from "@/lib/categorias";

// Mercado de la liga pública "todos contra todos": todos los jugadores están
// siempre disponibles, cualquiera puede tener al mismo jugador, y comprar o
// vender es instantáneo al valor de mercado.

type Orden = "valor-desc" | "valor-asc" | "elo-desc" | "elo-asc" | "puntos" | "nombre" | "categoria";
type Vista = "todos" | "mios";
type MensajeAccion = { tipo: "ok" | "error"; texto: string };

const POR_PAGINA = 50;

export default function MercadoPublico() {
  const { jugadoresLiga, squad, saldoFuturo, ficharJugador, venderJugador } = useGameState();
  const t = useT();

  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState<"todas" | "1" | "2" | "3">("todas");
  const [torneo, setTorneo] = useState(""); // "" = todos los torneos
  const [vista, setVista] = useState<Vista>("todos");
  const [orden, setOrden] = useState<Orden>("valor-desc");
  const [soloAsequibles, setSoloAsequibles] = useState(false);
  const [visibles, setVisibles] = useState(POR_PAGINA);
  const [seleccionadoId, setSeleccionadoId] = useState<string | null>(null);
  const [confirmandoVentaId, setConfirmandoVentaId] = useState<string | null>(null);
  const [puntosAbiertoId, setPuntosAbiertoId] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [mensajePorJugador, setMensajePorJugador] = useState<Record<string, MensajeAccion>>({});

  const maxPlantilla = useReglasJuego().maxPlantilla;
  const idsMiPlantilla = useMemo(
    () => new Set(squad.map((s) => s.jugador.id)),
    [squad]
  );
  const plantillaCompleta = squad.length >= maxPlantilla;

  // Solo los torneos sin archivar: con ellos se filtra quién sale y el desplegable de torneo.
  // La categoría que se enseña, filtra y ordena es la de lib/categorias.ts (por Elo).
  const jugadoresEnJuego = useMemo(
    () =>
      jugadoresLiga.map((j) => ({
        ...j,
        categoria: categoriaVisible(j),
        torneos: (j.torneos ?? []).filter((tor) => !tor.archivado),
      })),
    [jugadoresLiga]
  );

  const jugadoresFiltrados = useMemo(() => {
    const texto = sinTildes(busqueda.trim());

    const filtrados = jugadoresEnJuego.filter((j) => {
      if (!j.activo) return false;
      // Solo salen en el mercado los que juegan algún torneo sin archivar; los que ya
      // tienes en plantilla se quedan para poder venderlos.
      if (j.torneos.length === 0 && !idsMiPlantilla.has(j.id)) return false;
      if (vista === "mios" && !idsMiPlantilla.has(j.id)) return false;
      if (categoria !== "todas" && String(j.categoria) !== categoria) return false;
      if (!juegaTorneo(j, torneo)) return false;
      if (soloAsequibles && !idsMiPlantilla.has(j.id) && j.valorMercado > saldoFuturo) {
        return false;
      }
      if (texto) {
        return sinTildes(j.nombre).includes(texto) || sinTildes(j.club).includes(texto);
      }
      return true;
    });

    const porNombre = (a: { nombre: string }, b: { nombre: string }) =>
      a.nombre.localeCompare(b.nombre);

    if (orden === "valor-desc") {
      filtrados.sort((a, b) => b.valorMercado - a.valorMercado || porNombre(a, b));
    } else if (orden === "valor-asc") {
      filtrados.sort((a, b) => a.valorMercado - b.valorMercado || porNombre(a, b));
    } else if (orden === "elo-desc") {
      filtrados.sort((a, b) => b.elo - a.elo || porNombre(a, b));
    } else if (orden === "elo-asc") {
      filtrados.sort((a, b) => a.elo - b.elo || porNombre(a, b));
    } else if (orden === "puntos") {
      filtrados.sort((a, b) => b.puntosTotales - a.puntosTotales || porNombre(a, b));
    } else if (orden === "nombre") {
      filtrados.sort(porNombre);
    } else if (orden === "categoria") {
      filtrados.sort(
        (a, b) => a.categoria - b.categoria || b.valorMercado - a.valorMercado || porNombre(a, b)
      );
    }

    return filtrados;
  }, [jugadoresEnJuego, busqueda, categoria, torneo, vista, orden, soloAsequibles, idsMiPlantilla, saldoFuturo]);

  const jugadoresMostrados = jugadoresFiltrados.slice(0, visibles);

  const cambiarFiltro = (accion: () => void) => {
    accion();
    setVisibles(POR_PAGINA);
  };

  const toggleSeleccion = (id: string) => {
    setSeleccionadoId((prev) => (prev === id ? null : id));
    setConfirmandoVentaId(null);
    setPuntosAbiertoId(null);
  };

  const mostrarMensaje = (jugadorId: string, mensaje: MensajeAccion) => {
    setMensajePorJugador((prev) => ({ ...prev, [jugadorId]: mensaje }));
  };

  const onFichar = async (jugadorId: string, valor: number) => {
    setEnviando(true);
    const resultado = await ficharJugador(jugadorId);
    setEnviando(false);
    mostrarMensaje(
      jugadorId,
      resultado.ok
        ? { tipo: "ok", texto: t.mercado.fichadoPor(valor) }
        : { tipo: "error", texto: resultado.mensaje }
    );
  };

  const onVender = async (jugadorId: string, valor: number) => {
    setEnviando(true);
    const resultado = await venderJugador(jugadorId, valor);
    setEnviando(false);
    setConfirmandoVentaId(null);
    mostrarMensaje(
      jugadorId,
      resultado.ok
        ? { tipo: "ok", texto: t.mercado.vendidoPor(valor) }
        : { tipo: "error", texto: resultado.mensaje }
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t.mercado.titulo}</h2>
        <span className="text-sm text-neutral-500">
          {t.mercado.saldoYPlantilla(redondear2(saldoFuturo), squad.length, maxPlantilla)}
        </span>
      </div>

      <p className="text-xs text-neutral-500">
        {t.mercado.explicacionPublica}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            value={busqueda}
            onChange={(e) => cambiarFiltro(() => setBusqueda(e.target.value))}
            placeholder={t.mercado.buscarJugadorClub}
            className="w-full rounded-lg border border-neutral-300 py-2 pl-9 pr-3 text-sm dark:border-neutral-700 dark:bg-neutral-900"
          />
        </div>

        <select
          value={orden}
          onChange={(e) => cambiarFiltro(() => setOrden(e.target.value as Orden))}
          className="rounded-lg border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900"
        >
          <option value="valor-desc">{t.mercado.valorDesc}</option>
          <option value="valor-asc">{t.mercado.valorAsc}</option>
          <option value="elo-desc">{t.mercado.eloDesc}</option>
          <option value="elo-asc">{t.mercado.eloAsc}</option>
          <option value="puntos">{t.mercado.ordenarPuntos}</option>
          <option value="nombre">{t.mercado.ordenarNombre}</option>
          <option value="categoria">{t.mercado.ordenarCategoria}</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SelectorTorneo
          jugadores={jugadoresEnJuego}
          value={torneo}
          onChange={(id) => cambiarFiltro(() => setTorneo(id))}
        />

        <select
          value={categoria}
          onChange={(e) =>
            cambiarFiltro(() => setCategoria(e.target.value as "todas" | "1" | "2" | "3"))
          }
          className="rounded-lg border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900"
        >
          <option value="todas">{t.mercado.todasCategorias}</option>
          <option value="1">{t.mercado.categoriaN(1)}</option>
          <option value="2">{t.mercado.categoriaN(2)}</option>
          <option value="3">{t.mercado.categoriaN(3)}</option>
        </select>

        <select
          value={vista}
          onChange={(e) => cambiarFiltro(() => setVista(e.target.value as Vista))}
          className="rounded-lg border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900"
        >
          <option value="todos">{t.mercado.todosJugadores}</option>
          <option value="mios">{t.mercado.soloMiPlantilla}</option>
        </select>

        <label className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
          <input
            type="checkbox"
            checked={soloAsequibles}
            onChange={(e) => cambiarFiltro(() => setSoloAsequibles(e.target.checked))}
          />
          {t.mercado.soloAsequibles}
        </label>
      </div>

      {jugadoresFiltrados.length === 0 && (
        <p className="py-6 text-center text-sm text-neutral-500">
          {jugadoresLiga.length === 0
            ? t.mercado.sinJugadoresLiga
            : jugadoresEnJuego.every((j) => j.torneos.length === 0)
              ? t.mercado.sinTorneosEnJuego
              : t.mercado.sinCoincidenciasFiltros}
        </p>
      )}

      <div className="flex flex-col gap-2">
        {jugadoresMostrados.map((jugador) => {
          const estaSeleccionado = seleccionadoId === jugador.id;
          const enMiPlantilla = idsMiPlantilla.has(jugador.id);
          const mensaje = mensajePorJugador[jugador.id];
          const sinSaldo = !enMiPlantilla && jugador.valorMercado > saldoFuturo;
          const motivoBloqueo = enMiPlantilla
            ? null
            : plantillaCompleta
              ? t.mercado.plantillaLlena(maxPlantilla)
              : sinSaldo
                ? t.mercado.teFaltan(redondear2(jugador.valorMercado - saldoFuturo))
                : null;

          return (
            <div
              key={jugador.id}
              className="rounded-xl border border-neutral-200 dark:border-neutral-800"
            >
              {/* Es un div con role="button" (y no un <button>) porque dentro
                  va el enlace al perfil, y un enlace dentro de un botón no
                  funciona en todos los navegadores. */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => toggleSeleccion(jugador.id)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    toggleSeleccion(jugador.id);
                  }
                }}
                className="flex w-full cursor-pointer items-center gap-3 p-3 text-left"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 text-xs font-semibold dark:bg-neutral-800">
                  {jugador.nombre
                    .split(" ")
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")
                    .toUpperCase()}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">
                    <Link
                      href={`/jugadores/${jugador.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="hover:underline"
                    >
                      {jugador.nombre}
                    </Link>
                  </p>
                  <p className="text-xs text-neutral-500">
                    {jugador.club} · {t.ficha.categoria(jugador.categoria)} · Elo {jugador.elo}
                  </p>
                  <ProximoRivalLinea rivales={jugador.proximosRivales} className="mt-0.5" torneoResumido />
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {t.mercado.ptsTemporada(jugador.puntosTotales)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">{jugador.valorMercado} M</p>
                  {enMiPlantilla && (
                    <span className="mt-0.5 inline-block rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-800 dark:bg-green-900/40 dark:text-green-300">
                      {t.mercado.enTuPlantilla}
                    </span>
                  )}
                </div>
              </div>

              {estaSeleccionado && (
                <div className="flex flex-col gap-3 border-t border-neutral-200 p-3 dark:border-neutral-800">
                  {enMiPlantilla ? (
                    confirmandoVentaId === jugador.id ? (
                      <div className="flex gap-2">
                        <button
                          onClick={() => setConfirmandoVentaId(null)}
                          disabled={enviando}
                          className="flex-1 rounded-lg border border-neutral-300 py-2 text-sm font-medium disabled:opacity-40 dark:border-neutral-700"
                        >
                          {t.comun.cancelar}
                        </button>
                        <button
                          onClick={() => onVender(jugador.id, jugador.valorMercado)}
                          disabled={enviando}
                          className="flex-1 rounded-lg bg-neutral-900 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
                        >
                          {enviando ? t.mercado.vendiendo : t.mercado.siVenderPor(jugador.valorMercado)}
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmandoVentaId(jugador.id)}
                        disabled={enviando}
                        className="rounded-lg border border-neutral-300 py-2 text-sm font-medium disabled:opacity-40 dark:border-neutral-700"
                      >
                        {t.mercado.venderPor(jugador.valorMercado)}
                      </button>
                    )
                  ) : (
                    <button
                      onClick={() => onFichar(jugador.id, jugador.valorMercado)}
                      disabled={enviando || motivoBloqueo !== null}
                      className="rounded-lg bg-neutral-900 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
                    >
                      {enviando ? t.mercado.fichando : t.mercado.ficharPor(jugador.valorMercado)}
                    </button>
                  )}

                  {motivoBloqueo && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">{motivoBloqueo}</p>
                  )}

                  <button
                    onClick={() =>
                      setPuntosAbiertoId((prev) => (prev === jugador.id ? null : jugador.id))
                    }
                    className="rounded-lg border border-neutral-300 py-2 text-sm font-medium dark:border-neutral-700"
                  >
                    {puntosAbiertoId === jugador.id ? t.mercado.ocultarPuntos : t.mercado.verPuntos}
                  </button>

                  {puntosAbiertoId === jugador.id && (
                    <HistorialPuntosChart historial={jugador.historialPuntos} />
                  )}

                  {mensaje && (
                    <p
                      className={`text-xs ${
                        mensaje.tipo === "ok" ? "text-positive" : "text-negative"
                      }`}
                    >
                      {mensaje.texto}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {jugadoresFiltrados.length > visibles && (
        <button
          onClick={() => setVisibles((v) => v + POR_PAGINA)}
          className="rounded-lg border border-neutral-300 py-2.5 text-sm font-medium dark:border-neutral-700"
        >
          {t.mercado.mostrarMas(jugadoresFiltrados.length - visibles)}
        </button>
      )}
    </div>
  );
}
