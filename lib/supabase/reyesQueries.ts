import type { createClient } from "@/lib/supabase/client";
import { nombreNatural } from "@/lib/nombres";
import { categoriaVisible } from "@/lib/categorias";
import { URL_CHESS_RESULTS_REYES } from "@/lib/reyes";
import type { Categoria } from "@/lib/types";

type Supabase = ReturnType<typeof createClient>;

// Evento "Torneo de Reyes" (ver 0148_torneo_reyes.sql). Todo pasa por funciones del servidor:
// el cierre, el presupuesto, los límites y los puntos los valida la base de datos, no la pantalla.

export interface ReyesConfig {
  activo: boolean;
}

export interface ReyesJugador {
  id: string;
  nombre: string;
  elo: number | null;
  sexo: "M" | "F";
  club: string | null;
  equipoId: string | null;
  precio: number;
  destacado: boolean;
  destacadoTexto: string | null;
  titulo: string | null; // título FIDE (GM, IM, FM, CM, WGM, WIM, WFM, WCM)
  rondas: Record<string, number>; // ronda -> 0 | 0.5 | 1
  base: number; // puntos reales del torneo
  puntos: number; // puntos que daría en Fantasy (x2 si es jugadora, con tope), sin capitán
}

export interface ReyesEquipo {
  id: string;
  nombre: string;
  premio: boolean;
  jugadores: number;
}

export interface ReyesEstado {
  activo: true;
  nombre: string;
  ahora: string; // reloj del servidor (ISO)
  cierre: string; // ISO
  cerrada: boolean;
  presupuesto: number;
  maxJugadores: number;
  topeJugador: number;
  capitanMult: number;
  rondas: number;
  rondasJugadas: number;
  ligaId: string | null; // liga a la que se refieren "mi" y "participantes" (0156)
  participantes: number; // plantillas guardadas en esa liga
  equipos: ReyesEquipo[];
  jugadores: ReyesJugador[];
  mi: {
    tiene: boolean;
    equipoId: string | null;
    capitanId: string | null;
    jugadores: string[];
    puntos: number;
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- respuestas jsonb de la base de datos */
function leerJugador(j: any): ReyesJugador {
  return {
    id: j.id,
    nombre: nombreNatural(j.nombre),
    elo: j.elo ?? null,
    sexo: j.sexo === "F" ? "F" : "M",
    club: j.club ?? null,
    equipoId: j.equipo_id ?? null,
    precio: Number(j.precio),
    destacado: !!j.destacado,
    destacadoTexto: j.destacado_texto ?? null,
    titulo: j.titulo ?? null,
    rondas: j.rondas ?? {},
    base: Number(j.base ?? 0),
    puntos: Number(j.puntos ?? 0),
  };
}

export async function fetchReyesConfig(supabase: Supabase): Promise<ReyesConfig> {
  const { data, error } = await supabase.rpc("reyes_config");
  if (error || !data) return { activo: false };
  return { activo: !!(data as any).activo };
}

// La plantilla es por liga (0156): `leagueId` es la liga activa. Sin ella, el servidor usa la
// liga pública del usuario.
export async function fetchReyesEstado(
  supabase: Supabase,
  leagueId: string | null
): Promise<ReyesEstado | null> {
  const { data, error } = await supabase.rpc("reyes_estado", { p_league_id: leagueId || null });
  const d = data as any;
  if (error || !d || !d.activo) return null;
  return {
    activo: true,
    nombre: d.nombre,
    ahora: d.ahora,
    cierre: d.cierre,
    cerrada: !!d.cerrada,
    presupuesto: Number(d.presupuesto),
    maxJugadores: Number(d.max_jugadores),
    topeJugador: Number(d.tope_jugador),
    capitanMult: Number(d.capitan_mult),
    rondas: Number(d.rondas),
    rondasJugadas: Number(d.rondas_jugadas ?? 0),
    ligaId: d.liga_id ?? null,
    participantes: Number(d.participantes ?? 0),
    equipos: (d.equipos ?? []).map((e: any) => ({
      id: e.id,
      nombre: e.nombre,
      premio: !!e.premio,
      jugadores: Number(e.jugadores ?? 0),
    })),
    jugadores: (d.jugadores ?? []).map(leerJugador),
    mi: {
      tiene: !!d.mi?.tiene,
      equipoId: d.mi?.equipo_id ?? null,
      capitanId: d.mi?.capitan_id ?? null,
      jugadores: d.mi?.jugadores ?? [],
      puntos: Number(d.mi?.puntos ?? 0),
    },
  };
}

export type ResultadoAccion = { ok: true } | { ok: false; mensaje: string };

export async function guardarPlantillaReyes(
  supabase: Supabase,
  equipoId: string | null,
  jugadores: string[],
  capitanId: string | null,
  leagueId: string | null
): Promise<ResultadoAccion> {
  const { data, error } = await supabase.rpc("guardar_plantilla_reyes", {
    p_equipo: equipoId,
    p_jugadores: jugadores,
    p_capitan: capitanId,
    p_league_id: leagueId || null,
  });
  const d = data as any;
  if (error || !d) return { ok: false, mensaje: "No se pudo guardar. Inténtalo de nuevo." };
  return d.ok ? { ok: true } : { ok: false, mensaje: d.mensaje ?? "No se pudo guardar." };
}

export interface FilaReyes {
  posicion: number;
  userId: string;
  nombreManager: string;
  equipoNombre: string | null;
  puntos: number;
  puntosReales: number;
  jugadores: number;
  esYo: boolean;
  tienePlantilla: boolean; // false: es de la liga pero aún no ha hecho plantilla (sale con 0)
}

// `leagueId`: liga activa. Salen todos los miembros de esa liga, con su plantilla de esa liga (0156).
export async function fetchReyesClasificacion(
  supabase: Supabase,
  leagueId: string | null
): Promise<FilaReyes[]> {
  const { data, error } = await supabase.rpc("reyes_clasificacion", { p_league_id: leagueId || null });
  if (error || !data) return [];
  return (data as any[]).map((f) => ({
    posicion: f.posicion,
    userId: f.user_id,
    nombreManager: f.nombre_manager,
    equipoNombre: f.equipo_nombre ?? null,
    puntos: Number(f.puntos),
    puntosReales: Number(f.puntos_reales),
    jugadores: f.jugadores,
    esYo: !!f.es_yo,
    tienePlantilla: f.tiene_plantilla !== false,
  }));
}

export interface FilaEquipoReyes {
  posicion: number;
  equipoId: string;
  nombre: string;
  premio: boolean;
  integrantes: number;
  puntos: number;
  puntosReales: number;
}

export async function fetchReyesClasificacionEquipos(supabase: Supabase): Promise<FilaEquipoReyes[]> {
  const { data, error } = await supabase.rpc("reyes_clasificacion_equipos");
  if (error || !data) return [];
  return (data as any[]).map((f) => ({
    posicion: f.posicion,
    equipoId: f.equipo_id,
    nombre: f.nombre,
    premio: !!f.premio,
    integrantes: f.integrantes,
    puntos: Number(f.puntos),
    puntosReales: Number(f.puntos_reales),
  }));
}

export interface PlantillaAjena {
  equipo: string | null;
  capitanId: string | null;
  jugadores: { id: string; nombre: string; elo: number | null; sexo: "M" | "F"; base: number; puntos: number }[];
}

export async function fetchReyesPlantilla(
  supabase: Supabase,
  userId: string,
  leagueId: string | null
): Promise<PlantillaAjena | { mensaje: string } | null> {
  const { data, error } = await supabase.rpc("reyes_ver_plantilla", {
    p_user: userId,
    p_league_id: leagueId || null,
  });
  const d = data as any;
  if (error || !d) return null;
  if (!d.ok) return { mensaje: d.mensaje ?? "No disponible." };
  return {
    equipo: d.equipo ?? null,
    capitanId: d.capitan_id ?? null,
    jugadores: (d.jugadores ?? []).map((j: any) => ({
      id: j.id,
      nombre: nombreNatural(j.nombre),
      elo: j.elo ?? null,
      sexo: j.sexo === "F" ? "F" : "M",
      base: Number(j.base),
      puntos: Number(j.puntos),
    })),
  };
}

// Administración (todas comprueban es_root() en la base de datos) --------------------------------

export interface AdminReyesJugador extends Omit<ReyesJugador, "puntos" | "base" | "destacadoTexto"> {
  fideId: string | null;
  inscrito: boolean;
  destacadoTexto: string | null;
  precioManual: boolean;
  externo: boolean; // menor anónimo («Jugador externo <nº>»): sin nombre, FIDE ID ni año
  rankInicial: number | null; // nº del ranking inicial de Chess-Results
  playerId: string | null; // jugador del juego (players) con el que está enlazado
  sexoConocido: boolean; // el sexo viene de players (FIDE), no es el 'M' por defecto
  anioConocido: boolean; // players tiene año de nacimiento (necesario para el precio inicial)
}

export interface AdminReyes {
  evento: {
    nombre: string;
    activo: boolean;
    presupuesto: number;
    maxJugadores: number;
    topeJugador: number;
    capitanMult: number;
    rondas: number;
    equipoMinJugadores: number;
    estrellasN: number;
    cierre: string;
    mostrarEnJugadores: boolean; // sus inscritos salen en la pestaña Jugadores (0158)
  };
  equipos: ReyesEquipo[];
  jugadores: AdminReyesJugador[];
  plantillas: number;
  enPrueba: number;
}

export async function fetchAdminReyes(supabase: Supabase): Promise<AdminReyes | null> {
  const { data, error } = await supabase.rpc("admin_reyes_estado");
  const d = data as any;
  if (error || !d || !d.ok) return null;
  const e = d.evento;
  return {
    evento: {
      nombre: e.nombre,
      activo: !!e.activo,
      presupuesto: Number(e.presupuesto),
      maxJugadores: Number(e.max_jugadores),
      topeJugador: Number(e.tope_jugador),
      capitanMult: Number(e.capitan_mult),
      rondas: Number(e.rondas),
      equipoMinJugadores: Number(e.equipo_min_jugadores ?? 15),
      estrellasN: Number(e.estrellas_n ?? 6),
      cierre: e.cierre,
      mostrarEnJugadores: !!e.mostrar_en_jugadores,
    },
    equipos: (d.equipos ?? []).map((q: any) => ({
      id: q.id,
      nombre: q.nombre,
      premio: !!q.premio,
      jugadores: Number(q.jugadores ?? 0),
    })),
    jugadores: (d.jugadores ?? []).map((j: any) => ({
      id: j.id,
      nombre: j.nombre,
      fideId: j.fide_id ?? null,
      elo: j.elo ?? null,
      club: j.club ?? null,
      sexo: j.sexo === "F" ? "F" : "M",
      equipoId: j.equipo_id ?? null,
      inscrito: !!j.inscrito,
      destacado: !!j.destacado,
      destacadoTexto: j.destacado_texto ?? null,
      titulo: j.titulo ?? null,
      precio: Number(j.precio),
      precioManual: !!j.precio_manual,
      externo: !!j.externo,
      rankInicial: j.rank ?? null,
      playerId: j.player_id ?? null,
      sexoConocido: !!j.sexo_conocido,
      anioConocido: !!j.anio_conocido,
      rondas: j.rondas ?? {},
    })),
    plantillas: Number(d.plantillas ?? 0),
    enPrueba: Number(d.en_prueba ?? 0),
  };
}

export type RespuestaAdmin = { ok: true; datos: Record<string, any> } | { ok: false; mensaje: string };

function aRespuesta(error: unknown, data: any): RespuestaAdmin {
  if (error || !data) {
    // Solo la usa el panel de administración (root): se muestra el error técnico real de la base de datos.
    const tecnico = (error as { message?: string } | null)?.message;
    if (error) console.error("Admin Reyes:", error);
    return { ok: false, mensaje: tecnico ? `No se pudo completar la acción: ${tecnico}` : "No se pudo completar la acción." };
  }
  return data.ok ? { ok: true, datos: data } : { ok: false, mensaje: data.mensaje ?? "No se pudo completar la acción." };
}

// Interruptor "Mostrar en la pestaña Jugadores" de los inscritos de Reyes (0158).
export async function adminReyesMostrarEnJugadores(supabase: Supabase, mostrar: boolean): Promise<RespuestaAdmin> {
  const { data, error } = await supabase.rpc("admin_reyes_mostrar_en_jugadores", { p_mostrar: mostrar });
  return aRespuesta(error, data);
}

// Nombre del torneo del fantasy que se crea con los inscritos del Open de Reyes. Con él se
// reconoce si ya existe, para que el botón se pueda pulsar otra vez (añade a los que falten).
export const NOMBRE_TORNEO_REYES_FANTASY = "V Open Activo de Reyes Beraun Bera";

// Da de alta el Open de Reyes como torneo NORMAL del fantasy, para que sus inscritos salgan en
// el Mercado y se puedan fichar (fichar_jugador exige estar en tournament_players y activo):
//  1. Crea el torneo si no existe (sin archivar). Ojo: crear un torneo manda un aviso push a todos.
//  2. Inscribe en tournament_players a los inscritos de Reyes enlazados a `players` que falten.
//  3. Activa a los que estaban inactivos (se dieron de alta desde la carga de Reyes) y les sube
//     la categoría según su Elo (lib/categorias.ts), sin bajar a nadie: la categoría guardada es la
//     que cuenta para las reglas (máximo de 3ª), y estaban todos en 3ª.
// Los menores externos de Reyes no están en `players`: no entran (siguen solo en la pestaña Reyes).
// Solo root (RLS de tournaments, tournament_players y players).
export async function adminReyesCrearTorneoFantasy(
  supabase: Supabase,
  jugadores: { playerId: string; elo: number | null }[]
): Promise<RespuestaAdmin> {
  const fallo = (e: { message?: string } | null, paso: string): RespuestaAdmin => ({
    ok: false,
    mensaje: `No se pudo ${paso}${e?.message ? `: ${e.message}` : "."}`,
  });
  if (jugadores.length === 0) {
    return { ok: false, mensaje: "No hay inscritos enlazados a jugadores del juego. Carga antes la lista." };
  }

  // 1. Torneo
  const { data: existente, error: eBuscar } = await supabase
    .from("tournaments")
    .select("id")
    .eq("nombre", NOMBRE_TORNEO_REYES_FANTASY)
    .is("archivado_en", null)
    .maybeSingle();
  if (eBuscar) return fallo(eBuscar, "buscar el torneo");
  let torneoId = (existente as { id: string } | null)?.id ?? null;
  const creado = !torneoId;
  if (!torneoId) {
    const { data, error } = await supabase
      .from("tournaments")
      .insert({
        nombre: NOMBRE_TORNEO_REYES_FANTASY,
        organizador: "Beraun Bera X.T.",
        provincia: "Gipuzkoa",
        pais: "España",
        fecha_inicio: "2027-01-02",
        fecha_fin: "2027-01-02",
        numero_rondas: 7,
        sistema: "Sistema suizo",
        computo_elo: "FIDE",
        web_url: URL_CHESS_RESULTS_REYES,
      })
      .select("id")
      .single();
    if (error || !data) return fallo(error, "crear el torneo");
    torneoId = (data as { id: string }).id;
  }

  // 2. Inscripciones que falten
  const { data: yaInscritos, error: eInscritos } = await supabase
    .from("tournament_players")
    .select("player_id")
    .eq("tournament_id", torneoId);
  if (eInscritos) return fallo(eInscritos, "leer los inscritos del torneo");
  const ya = new Set(((yaInscritos ?? []) as { player_id: string }[]).map((r) => r.player_id));
  const nuevos = jugadores.filter((j) => !ya.has(j.playerId));
  if (nuevos.length > 0) {
    const { error } = await supabase
      .from("tournament_players")
      .insert(nuevos.map((j) => ({ tournament_id: torneoId, player_id: j.playerId })));
    if (error) return fallo(error, "inscribir a los jugadores");
  }

  // 3. Activar a los inactivos y subirles la categoría por Elo
  const ids = jugadores.map((j) => j.playerId);
  const { data: inactivos, error: eInactivos } = await supabase
    .from("players")
    .select("id, categoria, elo")
    .in("id", ids)
    .eq("activo", false);
  if (eInactivos) return fallo(eInactivos, "leer los jugadores inactivos");
  let activados = 0;
  for (const p of (inactivos ?? []) as { id: string; categoria: string; elo: number }[]) {
    const categoria = categoriaVisible({ categoria: Number(p.categoria) as Categoria, elo: p.elo });
    const { error } = await supabase
      .from("players")
      .update({ activo: true, categoria: String(categoria) })
      .eq("id", p.id);
    if (error) return fallo(error, "activar a los jugadores");
    activados++;
  }

  return { ok: true, datos: { creado, inscritos: nuevos.length, activados } };
}

export interface AjustesReyes {
  activo?: boolean;
  presupuesto?: number;
  maxJugadores?: number;
  topeJugador?: number;
  capitanMult?: number;
  cierreIso?: string;
  rondas?: number;
  equipoMinJugadores?: number;
  estrellasN?: number;
}

export async function adminReyesAjustes(supabase: Supabase, a: AjustesReyes): Promise<RespuestaAdmin> {
  const { data, error } = await supabase.rpc("admin_reyes_ajustes_evento", {
    p_activo: a.activo ?? null,
    p_presupuesto: a.presupuesto ?? null,
    p_max_jugadores: a.maxJugadores ?? null,
    p_tope_jugador: a.topeJugador ?? null,
    p_capitan_mult: a.capitanMult ?? null,
    p_cierre: a.cierreIso ?? null,
    p_rondas: a.rondas ?? null,
    p_equipo_min_jugadores: a.equipoMinJugadores ?? null,
    p_estrellas_n: a.estrellasN ?? null,
  });
  return aRespuesta(error, data);
}

export async function adminReyesRecalcularPrecios(supabase: Supabase): Promise<RespuestaAdmin> {
  const { data, error } = await supabase.rpc("admin_reyes_recalcular_precios");
  return aRespuesta(error, data);
}

export interface JugadorImportado {
  nombre: string;
  fide_id: string | null;
  elo: number | null;
  club: string | null;
  // Datos de la ficha de la FIDE (consulta explícita del administrador); null = sin dato.
  sexo?: "M" | "F" | null;
  anio_nacimiento?: number | null;
  titulo?: string | null;
  rank?: number | null; // nº del ranking inicial (identifica a los menores anónimos sin guardar su nombre)
}

// Carga los participantes en reyes_jugadores, da de alta en `players` a los que no estén y recalcula
// equipos y estrellas (todo en el servidor, solo root).
export async function adminReyesImportarJugadores(
  supabase: Supabase,
  jugadores: JugadorImportado[]
): Promise<RespuestaAdmin> {
  const { data, error } = await supabase.rpc("admin_reyes_importar_jugadores", { p_jugadores: jugadores });
  return aRespuesta(error, data);
}

export async function adminReyesEquiposAutomaticos(supabase: Supabase): Promise<RespuestaAdmin> {
  const { data, error } = await supabase.rpc("admin_reyes_equipos_automaticos");
  return aRespuesta(error, data);
}

// FIDE ID que hay que consultar a la FIDE: no están en `players` o les falta el sexo o el año.
export async function adminReyesPendientesFide(
  supabase: Supabase,
  ids: string[],
  todos = false
): Promise<string[] | null> {
  const { data, error } = await supabase.rpc("admin_reyes_pendientes_fide", { p_ids: ids, p_todos: todos });
  const d = data as any;
  if (error || !d || !d.ok) return null;
  return (d.pendientes ?? []) as string[];
}

// Sexo y año de nacimiento de UN jugador según su ficha en la FIDE (ruta /api/reyes/fide, solo root).
export async function consultarFide(
  fideId: string
): Promise<{ sexo: "M" | "F" | null; anio: number | null; titulo: string | null } | null> {
  try {
    const r = await fetch("/api/reyes/fide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fideId }),
    });
    const d = await r.json();
    if (!d?.ok) return null;
    return { sexo: d.sexo === "F" ? "F" : d.sexo === "M" ? "M" : null, anio: d.anio ?? null, titulo: d.titulo ?? null };
  } catch {
    return null;
  }
}

// Edita a mano un jugador: título FIDE, estrella (con texto) y sexo. Solo cambian las claves presentes.
export async function adminReyesJugadorEditar(
  supabase: Supabase,
  id: string,
  datos: { titulo?: string | null; destacado?: boolean; destacado_texto?: string | null; sexo?: "M" | "F" }
): Promise<RespuestaAdmin> {
  const { data, error } = await supabase.rpc("admin_reyes_jugador_editar", { p_id: id, p_datos: datos });
  return aRespuesta(error, data);
}

export async function adminReyesResultadosRonda(
  supabase: Supabase,
  ronda: number,
  resultados: { jugador_id: string; resultado: number | null }[]
): Promise<RespuestaAdmin> {
  const { data, error } = await supabase.rpc("admin_reyes_resultados_ronda", {
    p_ronda: ronda,
    p_resultados: resultados,
  });
  return aRespuesta(error, data);
}
/* eslint-enable @typescript-eslint/no-explicit-any */
