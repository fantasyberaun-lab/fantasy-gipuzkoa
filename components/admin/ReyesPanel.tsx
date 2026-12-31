"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  adminReyesAjustes,
  adminReyesEquiposAutomaticos,
  adminReyesImportarJugadores,
  adminReyesJugadorEditar,
  adminReyesMaxJugadoras,
  adminReyesMostrarEnJugadores,
  adminReyesPendientesFide,
  adminReyesRecalcularPrecios,
  adminReyesResultadosRonda,
  consultarFideLote,
  fetchAdminReyes,
  type AdminReyes,
  type JugadorImportado,
  type RespuestaAdmin,
} from "@/lib/supabase/reyesQueries";
import { pedirRonda, pedirTorneo } from "@/lib/importador/cliente";
import { URL_CHESS_RESULTS_REYES, resultadosDeRonda, type ResultadoRondaJugador } from "@/lib/reyes";
import { horaInputMadrid, isoDesdeMadrid } from "@/lib/mundial";

const INPUT =
  "rounded-lg border border-neutral-300 px-2.5 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-900";
const BOTON = "rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50";
const BOTON_SUAVE =
  "rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-900";
const BOTON_PELIGRO = "rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50";

function Seccion({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="text-base font-semibold">{titulo}</h2>
      {nota && <p className="mb-3 mt-0.5 text-xs text-neutral-500">{nota}</p>}
      <div className={nota ? "" : "mt-3"}>{children}</div>
    </section>
  );
}

// Fecha "YYYY-MM-DD" de un instante en hora de Madrid.
function fechaInputMadrid(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date(iso));
}

export default function ReyesPanel() {
  const supabase = useMemo(() => createClient(), []);
  const [d, setD] = useState<AdminReyes | null | undefined>(undefined);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [trabajando, setTrabajando] = useState(false);

  // Ajustes
  const [presupuesto, setPresupuesto] = useState("");
  const [maxJug, setMaxJug] = useState("");
  const [maxJugadoras, setMaxJugadoras] = useState("");
  const [tope, setTope] = useState("");
  const [capMult, setCapMult] = useState("");
  const [equipoMin, setEquipoMin] = useState("");
  const [cierreFecha, setCierreFecha] = useState("");
  const [cierreHora, setCierreHora] = useState("");

  // Importación
  const [url, setUrl] = useState(URL_CHESS_RESULTS_REYES);
  const [importados, setImportados] = useState<JugadorImportado[] | null>(null);
  const [pegado, setPegado] = useState("");
  const [progresoFide, setProgresoFide] = useState<{ hechos: number; total: number } | null>(null);
  const [fideHecha, setFideHecha] = useState(false); // ya se consultó la FIDE de esta lista
  const [fideFallidos, setFideFallidos] = useState<Set<string>>(new Set()); // FIDE ID cuya consulta falló
  const [fideTodos, setFideTodos] = useState(false); // consultar también los que ya están en el juego (títulos)
  const [busquedaJug, setBusquedaJug] = useState("");
  const [verTodos, setVerTodos] = useState(false);

  // Resultados
  const [ronda, setRonda] = useState(1);
  const [prevRonda, setPrevRonda] = useState<{
    resultados: ResultadoRondaJugador[];
    sinEmparejar: string[];
    pendientes: number;
  } | null>(null);

  const cargar = useCallback(async () => {
    adminReyesMaxJugadoras(supabase).then((r) => setMaxJugadoras(r.ok ? String(r.datos.max_jugadoras) : ""));
    const e = await fetchAdminReyes(supabase);
    setD(e);
    if (e) {
      const v = e.evento;
      setPresupuesto(String(v.presupuesto));
      setMaxJug(String(v.maxJugadores));
      setTope(String(v.topeJugador));
      setCapMult(String(v.capitanMult));
      setEquipoMin(String(v.equipoMinJugadores));
      setCierreFecha(fechaInputMadrid(v.cierre));
      setCierreHora(horaInputMadrid(v.cierre));
    }
  }, [supabase]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function ejecutar(
    accion: () => Promise<RespuestaAdmin>,
    exito: (datos: Record<string, unknown>) => string,
    confirmacion?: string
  ) {
    if (confirmacion && !window.confirm(confirmacion)) return;
    setTrabajando(true);
    setMsg(null);
    const r = await accion();
    setTrabajando(false);
    setMsg(r.ok ? { ok: true, texto: exito(r.datos) } : { ok: false, texto: r.mensaje });
    if (r.ok) await cargar();
    return r.ok;
  }

  async function leerChessResults() {
    setTrabajando(true);
    setMsg(null);
    const r = await pedirTorneo(url);
    setTrabajando(false);
    if (!r.ok) return setMsg({ ok: false, texto: r.mensaje });
    const lista: JugadorImportado[] = r.datos.jugadores.map((j) => ({
      nombre: j.nombre,
      fide_id: j.fideId,
      elo: j.elo,
      club: j.club,
      rank: j.rank,
    }));
    setImportados(lista);
    setFideHecha(false);
    setFideFallidos(new Set());
    setMsg({
      ok: true,
      texto:
        `He leído ${lista.length} jugadores de «${r.datos.nombre}».` +
        (r.datos.avisos.length ? ` ${r.datos.avisos.join(" ")}` : "") +
        " Revisa y pulsa «Cargar».",
    });
  }

  // Alternativa sin red: líneas "Nombre;FIDE;Elo;Club" (el club y el FIDE pueden ir vacíos).
  function leerPegado() {
    const lista: JugadorImportado[] = pegado
      .split("\n")
      .map((l) => l.split(/[;\t]/).map((x) => x.trim()))
      .filter((c) => c[0])
      .map((c) => ({
        nombre: c[0],
        fide_id: c[1] || null,
        elo: c[2] && /^\d{3,4}$/.test(c[2]) ? Number(c[2]) : null,
        club: c[3] || null,
      }));
    setImportados(lista);
    setFideHecha(false);
    setFideFallidos(new Set());
    setMsg({ ok: true, texto: `He leído ${lista.length} jugadores del texto. Revisa y pulsa «Cargar».` });
  }

  // Consulta la ficha de la FIDE de los participantes que aún no tienen sexo o año de nacimiento en
  // `players` (de uno en uno, con poca concurrencia: cada ficha pesa unos 700 KB). Acción explícita.
  async function consultarFideImportados() {
    if (!importados) return;
    const ids = importados.map((j) => j.fide_id).filter((x): x is string => !!x);
    setTrabajando(true);
    setMsg(null);
    const pendientes = await adminReyesPendientesFide(supabase, ids, fideTodos);
    if (pendientes === null) {
      setTrabajando(false);
      return setMsg({ ok: false, texto: "No se pudo comprobar qué jugadores faltan. ¿Está aplicada la migración 0150?" });
    }
    // Lotes de 20 FIDE ID por petición (el servidor consulta 6 a la vez y lee solo la cabecera de cada
    // ficha) y 2 lotes en paralelo: mucho menos que una petición por jugador.
    const lotes: string[][] = [];
    for (let i = 0; i < pendientes.length; i += 20) lotes.push(pendientes.slice(i, i + 20));
    const datos = new Map<string, { sexo: "M" | "F" | null; anio: number | null; titulo: string | null }>();
    const fallidos = new Set<string>();
    let hechos = 0;
    let fallos = 0;
    setProgresoFide({ hechos: 0, total: pendientes.length });
    const trabajador = async () => {
      for (let lote = lotes.shift(); lote; lote = lotes.shift()) {
        const r = await consultarFideLote(lote);
        for (const [id, f] of Object.entries(r.fichas)) datos.set(id, f);
        for (const id of r.fallidos) fallidos.add(id);
        fallos += r.fallidos.length;
        hechos += lote.length;
        setProgresoFide({ hechos, total: pendientes.length });
      }
    };
    await Promise.all([trabajador(), trabajador()]);
    setImportados(
      importados.map((j) => {
        const f = j.fide_id ? datos.get(j.fide_id) : undefined;
        return f ? { ...j, sexo: f.sexo, anio_nacimiento: f.anio, titulo: f.titulo } : j;
      })
    );
    setProgresoFide(null);
    setFideHecha(true);
    setFideFallidos(fallidos);
    setTrabajando(false);
    setMsg({
      ok: fallos === 0,
      texto:
        `Consultados ${pendientes.length} jugadores en la FIDE (${ids.length - pendientes.length} ya tenían los datos en el juego).` +
        (fallos
          ? ` ${fallos} fallaron y NO se cargarán hasta que repitas la consulta (sin la FIDE no se puede saber si son menores).`
          : "") +
        " Pulsa «Cargar» para guardarlos.",
    });
  }

  async function leerRonda() {
    if (!d) return;
    setTrabajando(true);
    setMsg(null);
    const r = await pedirRonda(url, ronda);
    setTrabajando(false);
    if (!r.ok) return setMsg({ ok: false, texto: r.mensaje });
    setPrevRonda(
      resultadosDeRonda(
        r.datos,
        d.jugadores.map((j) => ({
          id: j.id,
          nombre: j.nombre,
          fideId: j.fideId,
          externo: j.externo,
          rank: j.rankInicial,
        }))
      )
    );
  }

  if (d === undefined) return <p className="text-sm text-neutral-500">Cargando…</p>;
  if (d === null)
    return (
      <p className="text-sm text-red-600">No se pudo leer el estado del evento. ¿Está aplicada la migración 0148?</p>
    );

  const e = d.evento;
  const clubs = Array.from(
    d.jugadores.reduce((m, j) => {
      const k = j.club?.trim();
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
      return m;
    }, new Map<string, number>())
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);
  const mujeres = d.jugadores.filter((j) => j.sexo === "F").length;
  const sinEquipo = d.jugadores.filter((j) => !j.equipoId).length;
  const estrellas = d.jugadores.filter((j) => j.destacado);
  const sinFide = d.jugadores.filter((j) => !j.sexoConocido || !j.anioConocido);
  const sinVinculo = d.jugadores.filter((j) => !j.playerId).length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold">{e.nombre}</h2>
        <p className="text-sm text-neutral-500">
          V Open Activo de Reyes Beraun Bera, 2 de enero de 2027. Evento aparte: no toca saldos, plantillas ni mercado.
          Prueba antes con el modo prueba de un usuario (scripts SQL), no con estos botones.
        </p>
      </div>

      {msg && (
        <p
          role="status"
          className={`rounded-lg px-3 py-2 text-sm ${
            msg.ok
              ? "bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-300"
              : "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300"
          }`}
        >
          {msg.texto}
        </p>
      )}

      <Seccion titulo="Estado">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
              e.activo
                ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
            }`}
          >
            {e.activo ? "Encendido para todos" : "Apagado"}
          </span>
          <span>{d.jugadores.length} jugadores</span>
          <span>{mujeres} jugadoras</span>
          <span>{sinEquipo} sin equipo</span>
          <span>{estrellas.length} estrellas</span>
          <span>{d.equipos.length} equipos</span>
          <span>{d.plantillas} plantillas guardadas</span>
          <span>{d.enPrueba} en modo prueba</span>
        </div>
        <div className="mt-3 flex gap-2">
          {e.activo ? (
            <button
              type="button"
              className={BOTON_PELIGRO}
              disabled={trabajando}
              onClick={() =>
                ejecutar(
                  () => adminReyesAjustes(supabase, { activo: false }),
                  () => "Evento apagado.",
                  "¿Apagar el evento? Desaparece la pestaña Reyes para todos (las plantillas se conservan)."
                )
              }
            >
              Apagar evento
            </button>
          ) : (
            <button
              type="button"
              className={BOTON}
              disabled={trabajando}
              onClick={() =>
                ejecutar(
                  () => adminReyesAjustes(supabase, { activo: true }),
                  () => "Evento encendido.",
                  "¿Encender el Torneo de Reyes para TODOS los usuarios? Aparece la pestaña Reyes. No cambia saldos ni plantillas."
                )
              }
            >
              Encender evento
            </button>
          )}
        </div>
        {/* 0158: sus inscritos (enlazados a un jugador del juego) salen en la pestaña Jugadores. */}
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={e.mostrarEnJugadores}
            disabled={trabajando}
            onChange={(ev) =>
              ejecutar(
                () => adminReyesMostrarEnJugadores(supabase, ev.target.checked),
                () =>
                  ev.target.checked
                    ? "Los inscritos de Reyes salen en la pestaña Jugadores."
                    : "Los inscritos de Reyes ya no filtran la pestaña Jugadores."
              )
            }
          />
          Mostrar los {d.jugadores.filter((j) => j.inscrito && j.playerId).length} inscritos en la pestaña Jugadores
        </label>

      </Seccion>

      <Seccion
        titulo="Ajustes"
        nota="Cámbialos ANTES de abrir el evento: con plantillas ya guardadas no se revisan. El precio de cada jugador es su precio de mercado normal del juego (no hay fórmula propia)."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ["Presupuesto (M)", presupuesto, setPresupuesto],
              ["Máx. jugadores", maxJug, setMaxJug],
              ["Máx. jugadoras (chicas)", maxJugadoras, setMaxJugadoras],
              ["Tope por jugador (pts)", tope, setTope],
              ["Multiplicador capitán", capMult, setCapMult],
              ["Equipo si tiene MÁS de (jugadores)", equipoMin, setEquipoMin],
            ] as [string, string, (v: string) => void][]
          ).map(([etiqueta, valor, set]) => (
            <label key={etiqueta} className="flex flex-col gap-1 text-xs text-neutral-500">
              {etiqueta}
              <input className={INPUT} inputMode="decimal" value={valor} onChange={(ev) => set(ev.target.value)} />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-xs text-neutral-500">
            Cierre de plantillas (hora de Madrid)
            <span className="flex gap-1">
              <input type="date" className={INPUT} value={cierreFecha} onChange={(ev) => setCierreFecha(ev.target.value)} />
              <input type="time" className={INPUT} value={cierreHora} onChange={(ev) => setCierreHora(ev.target.value)} />
            </span>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className={BOTON}
            disabled={trabajando}
            onClick={() =>
              ejecutar(
                async () => {
                  if (maxJugadoras.trim()) {
                    const r = await adminReyesMaxJugadoras(supabase, Number(maxJugadoras));
                    if (!r.ok) return r;
                  }
                  return adminReyesAjustes(supabase, {
                    presupuesto: Number(presupuesto.replace(",", ".")),
                    maxJugadores: Number(maxJug),
                    topeJugador: Number(tope.replace(",", ".")),
                    capitanMult: Number(capMult.replace(",", ".")),
                    equipoMinJugadores: Number(equipoMin),
                    cierreIso: cierreFecha && cierreHora ? isoDesdeMadrid(cierreFecha, cierreHora) : undefined,
                  });
                },
                () => "Ajustes guardados. Pulsa «Recalcular equipos» si has cambiado el mínimo por equipo."
              )
            }
          >
            Guardar ajustes
          </button>
        </div>
      </Seccion>

      <Seccion
        titulo="Cargar participantes"
        nota="Idempotente: se puede repetir cuantas veces haga falta. Reglas: (1) si ya están en el juego, se enlazan; (2) nacidos en 2013 o después y no registrados (menores de 14 años en 2027): se guardan como «Jugador externo <nº>», sin nombre, FIDE ID ni año, como los «rivales externos» de la primera liga; sus resultados se asocian por el nº de ranking inicial de Chess-Results (carga final, con la lista cerrada); (3) adultos con FIDE ID, año y sexo de la FIDE: se dan de alta en el juego (players, inactivos); (4) el resto son no federados: solo viven en Reyes, sexo M salvo que lo cambies, y precio inicial según Elo sin edad."
      >
        <label className="flex flex-col gap-1 text-xs text-neutral-500">
          Enlace de Chess-Results
          <input className={INPUT} value={url} onChange={(ev) => setUrl(ev.target.value)} />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={BOTON_SUAVE} disabled={trabajando} onClick={leerChessResults}>
            Leer lista de Chess-Results
          </button>
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium">O pegar una lista a mano</summary>
          <p className="mt-1 text-xs text-neutral-500">Una persona por línea: Nombre ; FIDE ID ; Elo ; Club (FIDE y club pueden ir vacíos).</p>
          <textarea
            className={`${INPUT} mt-1 h-32 w-full font-mono`}
            value={pegado}
            onChange={(ev) => setPegado(ev.target.value)}
          />
          <button type="button" className={`${BOTON_SUAVE} mt-1`} onClick={leerPegado} disabled={!pegado.trim()}>
            Leer el texto
          </button>
        </details>
        {importados && (
          <div className="mt-3 rounded-lg bg-neutral-50 p-3 text-sm dark:bg-neutral-900">
            <p className="font-medium">{importados.length} jugadores leídos</p>
            <ul className="mt-1 max-h-40 overflow-auto text-xs text-neutral-600 dark:text-neutral-400">
              {importados.slice(0, 40).map((j, i) => (
                <li key={i}>
                  {j.nombre} · {j.elo ?? "sin Elo"} · {j.club ?? "—"}
                </li>
              ))}
              {importados.length > 40 && <li>… y {importados.length - 40} más</li>}
            </ul>
            <p className="mt-2 text-xs text-neutral-500">
              {importados.filter((j) => j.anio_nacimiento).length} con año de nacimiento y{" "}
              {importados.filter((j) => j.sexo).length} con sexo de la FIDE.
              {progresoFide && ` Consultando la FIDE: ${progresoFide.hechos} de ${progresoFide.total}…`}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className={BOTON_SUAVE}
                disabled={trabajando || !importados.some((j) => j.fide_id)}
                onClick={consultarFideImportados}
              >
                1. Consultar la FIDE (sexo, año y título)
              </button>
              <label className="flex items-center gap-1 text-xs text-neutral-500">
                <input type="checkbox" checked={fideTodos} onChange={(ev) => setFideTodos(ev.target.checked)} />
                también los que ya están en el juego (para sacar el título)
              </label>
              <button
                type="button"
                className={BOTON}
                disabled={trabajando || importados.length === 0 || (!fideHecha && importados.some((j) => j.fide_id))}
                onClick={async () => {
                  const ok = await ejecutar(
                    () =>
                      adminReyesImportarJugadores(
                        supabase,
                        importados.filter((j) => !(j.fide_id && fideFallidos.has(j.fide_id)))
                      ),
                    (x) =>
                      `Cargados: ${x.nuevos} nuevos y ${x.actualizados} actualizados en el evento; ${x.altas_players} dados de alta en el juego y ${x.vinculados} ya existían. ${x.no_federados} no federados (solo en Reyes). ${x.menores_externos} menores de 14 años guardados como «Jugador externo» anónimo (sin nombre).${x.menores_sin_ranking ? ` ${x.menores_sin_ranking} menores omitidos por no tener nº de ranking (lista pegada).` : ""} ${x.equipos} equipos automáticos.` +
                      ((x.errores as string[] | undefined)?.length
                        ? ` Fallaron: ${(x.errores as string[]).join(" | ")}`
                        : "")
                  );
                  if (ok) setImportados(null);
                }}
              >
                2. Cargar {importados.length} jugadores{!fideHecha && importados.some((j) => j.fide_id) ? " (consulta antes la FIDE)" : ""}
              </button>
            </div>
          </div>
        )}
      </Seccion>

      <Seccion
        titulo="Equipos, estrellas y precios"
        nota="Equipos automáticos: los clubs con MÁS jugadores que el mínimo (estricto). Los clubs «Beraun» son equipo pero no optan al premio. Las estrellas y los títulos se eligen a mano en la sección de abajo."
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={BOTON_SUAVE}
            disabled={trabajando}
            onClick={() =>
              ejecutar(
                () => adminReyesEquiposAutomaticos(supabase),
                (x) => `${x.equipos} equipos (más de ${x.minimo} jugadores) recalculados.`
              )
            }
          >
            Recalcular equipos
          </button>
          <button
            type="button"
            className={BOTON_SUAVE}
            disabled={trabajando}
            onClick={() =>
              ejecutar(
                () => adminReyesRecalcularPrecios(supabase),
                (x) => `Precios y sexo actualizados desde el mercado (${x.actualizados} jugadores; ${x.sin_vinculo} sin enlace con el juego).`,
                "¿Copiar el precio de mercado actual del juego a los jugadores de Reyes?"
              )
            }
          >
            Actualizar precios y sexo desde el mercado
          </button>
        </div>
        {d.equipos.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {d.equipos.map((q) => (
              <li key={q.id}>
                <span className="font-medium">{q.nombre}</span>{" "}
                <span className="text-xs text-neutral-500">
                  {q.jugadores} jugadores · {q.premio ? "opta al premio" : "no opta al premio"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-neutral-500">Todavía no hay equipos (ningún club supera el mínimo).</p>
        )}
        {clubs.length > 0 && (
          <p className="mt-3 text-xs text-neutral-500">
            Clubs con más participantes: {clubs.map(([c, n]) => `${c} (${n})`).join(" · ")}
          </p>
        )}
        {estrellas.length > 0 && (
          <p className="mt-1 text-xs text-neutral-500">
            Estrellas: {estrellas.map((j) => `${j.nombre} (${j.elo ?? "—"})`).join(" · ")}
          </p>
        )}
        {(sinFide.length > 0 || sinVinculo > 0) && (
          <details className="mt-3 text-xs text-amber-700 dark:text-amber-400">
            <summary className="cursor-pointer">
              {sinFide.length} jugadores sin sexo o año de nacimiento en el juego
              {sinVinculo > 0 ? ` · ${sinVinculo} sin enlace con players` : ""}
            </summary>
            <p className="mt-1">
              Sin año de nacimiento el precio inicial no usa la edad; sin sexo cuentan como hombres. Complétalos en
              Admin &gt; Jugadores y pulsa «Actualizar precios y sexo desde el mercado».
            </p>
            <ul className="mt-1 max-h-40 columns-1 overflow-auto sm:columns-2">
              {sinFide.slice(0, 80).map((j) => (
                <li key={j.id}>
                  {j.nombre}
                  {!j.playerId && !j.externo && " · no federado"}
                  {!j.sexoConocido && j.playerId && " · sexo"}
                  {!j.anioConocido && " · año"}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Seccion>

      <Seccion
        titulo="Estrellas, títulos y equipo Beraun Bera"
        nota="Marca a mano las estrellas del torneo («jugadores a seguir»; si no marcas ninguna, la sección no sale), corrige el título FIDE y mete en el equipo Beraun Bera a quien en Chess-Results salga sin club o con otro (búscalo por nombre y pulsa «Meter en Beraun Bera»: se mantiene aunque recargues los participantes). Los cambios se guardan al momento."
      >
        <input
          className={`${INPUT} w-full sm:w-72`}
          placeholder="Buscar jugador…"
          value={busquedaJug}
          onChange={(ev) => setBusquedaJug(ev.target.value)}
        />
        <label className="ml-3 inline-flex items-center gap-1 text-xs text-neutral-500">
          <input type="checkbox" checked={verTodos} onChange={(ev) => setVerTodos(ev.target.checked)} />
          Ver todos los jugadores
        </label>
        {estrellas.length > 0 && (
          <p className="mt-2 text-xs text-neutral-500">{estrellas.length} estrellas marcadas (aparecen primero).</p>
        )}
        <ul className="mt-2 flex max-h-96 flex-col divide-y divide-neutral-100 overflow-auto text-sm dark:divide-neutral-800">
          {[...d.jugadores]
            .filter((j) => {
              const q = busquedaJug.trim().toLowerCase();
              if (q) {
                // Sin importar el orden de las palabras ("Carlos Albornoz" o "Albornoz, Carlos"), las
                // tildes ni las mayúsculas: cada palabra buscada debe estar en nombre, club o FIDE ID.
                const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                const texto = plano(`${j.nombre} ${j.club ?? ""} ${j.fideId ?? ""}`);
                return plano(q)
                  .split(/[\s,]+/)
                  .filter(Boolean)
                  .every((palabra) => texto.includes(palabra));
              }
              return verTodos || j.destacado || !!j.titulo || !!j.clubForzado || (j.elo ?? 0) >= 2200;
            })
            .sort((a, b) => Number(b.destacado) - Number(a.destacado) || (b.elo ?? 0) - (a.elo ?? 0))
            .slice(0, 200)
            .map((j) => (
              <li key={j.id} className="flex flex-wrap items-center gap-2 py-1.5">
                <span className="min-w-0 flex-1">
                  {j.nombre} <span className="text-xs text-neutral-500">{j.elo ?? "—"}</span>
                  <span className="block text-xs text-neutral-500">{j.club ?? "sin club"}</span>
                </span>
                <select
                  className={INPUT}
                  value={j.titulo ?? ""}
                  disabled={trabajando}
                  onChange={(ev) =>
                    ejecutar(
                      () => adminReyesJugadorEditar(supabase, j.id, { titulo: ev.target.value || null }),
                      () => "Título guardado."
                    )
                  }
                >
                  {["", "GM", "IM", "FM", "CM", "WGM", "WIM", "WFM", "WCM"].map((t) => (
                    <option key={t} value={t}>
                      {t || "sin título"}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={j.destacado ? BOTON : BOTON_SUAVE}
                  disabled={trabajando}
                  onClick={() =>
                    ejecutar(
                      () => adminReyesJugadorEditar(supabase, j.id, { destacado: !j.destacado }),
                      () => (j.destacado ? "Estrella quitada." : "Estrella marcada.")
                    )
                  }
                >
                  {j.destacado ? "★ Estrella" : "☆ Marcar"}
                </button>
                <button
                  type="button"
                  className={j.clubForzado ? BOTON : BOTON_SUAVE}
                  disabled={trabajando}
                  title={j.clubForzado ? "Quitar la marca: el club será el de Chess-Results" : "Ponerle el club Beraun Bera aunque en Chess-Results salga otro"}
                  onClick={() =>
                    ejecutar(
                      () => adminReyesJugadorEditar(supabase, j.id, { club_forzado: j.clubForzado ? null : "Beraun Bera" }),
                      () => (j.clubForzado ? "Marca de Beraun Bera quitada." : "Metido en Beraun Bera.")
                    )
                  }
                >
                  {j.clubForzado ? "✓ Beraun Bera" : "Meter en Beraun Bera"}
                </button>
              </li>
            ))}
        </ul>
        {!busquedaJug.trim() && (
          <p className="mt-1 text-xs text-neutral-500">Sin buscar se muestran las estrellas, los que tienen título, los metidos en Beraun Bera a mano y los de Elo 2200 o más (máx. 200).</p>
        )}
      </Seccion>

      <Seccion
        titulo="Resultados de las rondas"
        nota="Durante el torneo: lee cada ronda de Chess-Results, revisa y guarda. Idempotente (repetirlo corrige)."
      >
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-neutral-500">
            Ronda
            <select
              className={INPUT}
              value={ronda}
              onChange={(ev) => {
                setRonda(Number(ev.target.value));
                setPrevRonda(null);
              }}
            >
              {Array.from({ length: e.rondas }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={BOTON_SUAVE} disabled={trabajando} onClick={leerRonda}>
            Leer ronda de Chess-Results
          </button>
        </div>
        {prevRonda && (
          <div className="mt-3 rounded-lg bg-neutral-50 p-3 text-sm dark:bg-neutral-900">
            <p>
              {prevRonda.resultados.length} resultados listos
              {prevRonda.pendientes > 0 && ` · ${prevRonda.pendientes} partidas sin resultado todavía (no se guardan)`}
            </p>
            {prevRonda.sinEmparejar.length > 0 && (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                No encontrados en la lista de jugadores ({prevRonda.sinEmparejar.length}):{" "}
                {prevRonda.sinEmparejar.slice(0, 15).join(", ")}
                {prevRonda.sinEmparejar.length > 15 && "…"}
              </p>
            )}
            <button
              type="button"
              className={`${BOTON} mt-2`}
              disabled={trabajando || prevRonda.resultados.length === 0}
              onClick={async () => {
                const ok = await ejecutar(
                  () =>
                    adminReyesResultadosRonda(
                      supabase,
                      ronda,
                      prevRonda.resultados.map((x) => ({ jugador_id: x.jugadorId, resultado: x.resultado }))
                    ),
                  (x) => `Ronda ${ronda}: ${x.guardados} resultados guardados.`
                );
                if (ok) setPrevRonda(null);
              }}
            >
              Guardar resultados de la ronda {ronda}
            </button>
          </div>
        )}
      </Seccion>

    </div>
  );
}
