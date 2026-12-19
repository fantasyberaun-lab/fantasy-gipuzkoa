// Perfil de un jugador: datos básicos y, por cada torneo en el que juega,
// sus partidas, sus puntos de torneo y su performance Elo. Todo son
// lecturas públicas.

import type { createClient } from "@/lib/supabase/client";
import type { Categoria, PuntosJornada, ResultadoPartida } from "@/lib/types";
import { calcularEstadisticas, type EstadisticasJugador } from "@/lib/torneos";
import { gameConfig } from "@/lib/gameConfig";
import { nombreNatural } from "@/lib/nombres";

type Supabase = ReturnType<typeof createClient>;

export interface PartidaPerfil {
  jornada: number; // número dentro de su torneo
  resultado: ResultadoPartida;
  rivalId: string | null; // null si el rival no está en la base de jugadores
  rivalNombre: string | null;
  rivalElo: number | null;
  puntosFantasy: number;
}

export interface TorneoPerfil {
  id: string;
  nombre: string;
  categoria: Categoria | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  partidas: PartidaPerfil[]; // por orden de jornada
  descansos: number[]; // jornadas en las que quedó sin emparejar
  estadisticas: EstadisticasJugador;
  puntosFantasy: number;
}

export interface PerfilJugador {
  id: string;
  nombre: string;
  club: string;
  categoria: Categoria;
  elo: number;
  // Elo del periodo anterior (0 = no tenía Elo); null si aún no hay histórico.
  eloAnterior: number | null;
  // Texto ya preparado por la base de datos (vista jugadores_ficha): "sub20"
  // para menores de 20 años, o "2004" (solo el año, la edad se descarta en cliente) para el resto. El año de
  // nacimiento real de un menor nunca llega al navegador.
  nacimiento: string | null;
  sexo: string | null;
  fideId: string | null;
  valorMercado: number;
  activo: boolean;
  torneos: TorneoPerfil[];
}

// La vista devuelve "2004 (22 años)" o "sub20": nos quedamos solo con el año
// (o "sub20") y descartamos la edad.
function soloAnioNacimiento(texto: string | null): string | null {
  if (!texto) return null;
  if (texto === "sub20") return texto;
  const m = texto.match(/^(\d{4})/);
  return m ? m[1] : null;
}

export async function fetchPerfilJugador(
  supabase: Supabase,
  playerId: string
): Promise<PerfilJugador | null> {
  const { data: p, error } = await supabase
    .from("players")
    .select("id, nombre, club, categoria, elo, elo_anterior, sexo, fide_id, valor_mercado, activo")
    .eq("id", playerId)
    .maybeSingle();

  if (error || !p) return null;

  const { data: ficha } = await supabase
    .from("jugadores_ficha")
    .select("nacimiento_texto")
    .eq("id", playerId)
    .maybeSingle();

  const [{ data: inscripciones }, { data: resultados }, { data: descansos }] =
    await Promise.all([
      supabase
        .from("tournament_players")
        .select("tournament_id")
        .eq("player_id", playerId),
      supabase
        .from("results")
        .select(
          "resultado, rival_player_id, rival_elo_en_el_momento, puntos_fantasy, matchdays (numero, tournament_id)"
        )
        .eq("player_id", playerId),
      supabase
        .from("matchday_byes")
        .select("matchdays (numero, tournament_id)")
        .eq("player_id", playerId),
    ]);

  // Torneos en los que está inscrito, más cualquiera donde tenga partidas
  // aunque se le quitara de la lista después.
  const idsTorneos = new Set<string>();
  for (const i of (inscripciones ?? []) as any[]) idsTorneos.add(i.tournament_id);
  for (const r of (resultados ?? []) as any[]) {
    if (r.matchdays?.tournament_id) idsTorneos.add(r.matchdays.tournament_id);
  }
  for (const d of (descansos ?? []) as any[]) {
    if (d.matchdays?.tournament_id) idsTorneos.add(d.matchdays.tournament_id);
  }

  let filasTorneos: any[] = [];
  if (idsTorneos.size > 0) {
    const { data } = await supabase
      .from("tournaments")
      .select("id, nombre, categoria, fecha_inicio, fecha_fin")
      .in("id", [...idsTorneos]);
    filasTorneos = data ?? [];
  }

  const idsRivales = [
    ...new Set(
      ((resultados ?? []) as any[])
        .map((r) => r.rival_player_id as string | null)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const nombresRivales = new Map<string, string>();
  if (idsRivales.length > 0) {
    const { data } = await supabase.from("players").select("id, nombre").in("id", idsRivales);
    for (const r of (data ?? []) as any[]) nombresRivales.set(r.id, r.nombre);
  }

  const torneos: TorneoPerfil[] = filasTorneos.map((t) => {
    const descansosTorneo = ((descansos ?? []) as any[])
      .filter((d) => d.matchdays?.tournament_id === t.id)
      .map((d) => d.matchdays.numero as number)
      .sort((a, b) => a - b);

    const partidas: PartidaPerfil[] = ((resultados ?? []) as any[])
      .filter((r) => r.matchdays?.tournament_id === t.id)
      .map((r) => ({
        jornada: r.matchdays.numero as number,
        resultado: r.resultado as ResultadoPartida,
        rivalId: r.rival_player_id ?? null,
        rivalNombre: r.rival_player_id ? nombresRivales.get(r.rival_player_id) ?? null : null,
        rivalElo: r.rival_elo_en_el_momento ?? null,
        puntosFantasy: r.puntos_fantasy ?? 0,
      }))
      .sort((a, b) => a.jornada - b.jornada);

    return {
      id: t.id,
      nombre: t.nombre,
      categoria: t.categoria ? (Number(t.categoria) as Categoria) : null,
      fechaInicio: t.fecha_inicio,
      fechaFin: t.fecha_fin,
      partidas,
      descansos: descansosTorneo,
      estadisticas: calcularEstadisticas(
        partidas.map((x) => ({ resultado: x.resultado, rivalElo: x.rivalElo }))
      ),
      puntosFantasy:
        partidas.reduce((total, x) => total + x.puntosFantasy, 0) +
        descansosTorneo.length * gameConfig.puntosPorDescanso,
    };
  });

  return {
    id: p.id,
    nombre: nombreNatural(p.nombre),
    club: p.club ?? "",
    categoria: Number(p.categoria) as Categoria,
    elo: p.elo,
    eloAnterior: p.elo_anterior ?? null,
    nacimiento: soloAnioNacimiento(ficha?.nacimiento_texto ?? null),
    sexo: p.sexo ?? null,
    fideId: p.fide_id ?? null,
    valorMercado: Number(p.valor_mercado),
    activo: p.activo,
    torneos,
  };
}

export interface PuntoValor {
  fecha: string; // ISO
  valor: number; // en M
  cambioPct: number | null;
  motivo: "inicial" | "diaria" | "resultado" | "correccion" | "ajuste" | "elo";
}

// Evolución del valor de mercado de un jugador (tabla player_value_history,
// lectura pública). Orden cronológico.
export async function fetchHistorialValor(
  supabase: Supabase,
  playerId: string
): Promise<PuntoValor[]> {
  const { data, error } = await supabase
    .from("player_value_history")
    .select("valor, cambio_pct, motivo, created_at")
    .eq("player_id", playerId)
    .order("created_at", { ascending: true });

  if (error || !data) return [];

  return (data as any[]).map((h) => ({
    fecha: h.created_at as string,
    valor: Number(h.valor),
    cambioPct: h.cambio_pct === null ? null : Number(h.cambio_pct),
    motivo: h.motivo,
  }));
}

export interface PuntoElo {
  periodo: string; // YYYY-MM-DD (primer día del mes de la lista FIDE)
  elo: number;
  eloAnterior: number | null;
}

// Evolución del Elo de un jugador (tabla player_elo_history, lectura pública),
// un punto por lista mensual. Orden cronológico.
export async function fetchHistorialElo(
  supabase: Supabase,
  playerId: string
): Promise<PuntoElo[]> {
  const { data, error } = await supabase
    .from("player_elo_history")
    .select("periodo, elo, elo_anterior")
    .eq("player_id", playerId)
    .order("periodo", { ascending: true });

  if (error || !data) return [];

  return (data as any[]).map((h) => ({
    periodo: h.periodo as string,
    elo: Number(h.elo),
    eloAnterior: h.elo_anterior === null ? null : Number(h.elo_anterior),
  }));
}

// Qué jugadores salen en la pestaña Jugadores (0158). Si algún torneo (o el Torneo de Reyes)
// tiene activado "Mostrar en la pestaña Jugadores", solo sus inscritos; si no, todos.
export interface FiltroJugadores {
  filtrar: boolean;
  torneos: string[]; // nombres de lo activado, para la nota de la pestaña
  ids: Set<string>;
  // Puntos de cada jugador SOLO en los torneos sin archivar (en la pestaña Jugadores
  // solo cuentan esos). Se leen de results: el historial de player_status no dice de
  // qué torneo es cada jornada. Jugador sin entrada = 0 puntos.
  puntosActivos: Map<string, PuntosJornada[]>;
}

const PAGINA_RESULTADOS = 1000; // Supabase corta en 1000 filas por consulta

async function fetchPuntosTorneosActivos(supabase: Supabase): Promise<Map<string, PuntosJornada[]>> {
  const porJugador = new Map<string, PuntosJornada[]>();
  const { data: activos } = await supabase
    .from("tournaments")
    .select("id, nombre")
    .is("archivado_en", null);
  const torneos = (activos ?? []) as { id: string; nombre: string }[];
  if (torneos.length === 0) return porJugador;
  const nombrePorId = new Map(torneos.map((t) => [t.id, t.nombre]));

  for (let desde = 0; ; desde += PAGINA_RESULTADOS) {
    const { data, error } = await supabase
      .from("results")
      .select("player_id, puntos_fantasy, matchdays!inner(id, numero, tournament_id)")
      .in("matchdays.tournament_id", [...nombrePorId.keys()])
      .range(desde, desde + PAGINA_RESULTADOS - 1);
    if (error || !data) break;
    /* eslint-disable @typescript-eslint/no-explicit-any -- fila con relación embebida */
    for (const r of data as any[]) {
      const m = Array.isArray(r.matchdays) ? r.matchdays[0] : r.matchdays;
      if (!m) continue;
      const lista = porJugador.get(r.player_id) ?? [];
      lista.push({
        jornada: m.numero,
        puntos: Number(r.puntos_fantasy ?? 0),
        id: m.id,
        torneo: nombrePorId.get(m.tournament_id) ?? null,
      });
      porJugador.set(r.player_id, lista);
    }
    /* eslint-enable @typescript-eslint/no-explicit-any */
    if (data.length < PAGINA_RESULTADOS) break;
  }
  for (const lista of porJugador.values()) lista.sort((a, b) => a.jornada - b.jornada);
  return porJugador;
}

export async function fetchFiltroJugadores(supabase: Supabase): Promise<FiltroJugadores> {
  const [visibles, puntosActivos] = await Promise.all([
    supabase.rpc("jugadores_visibles"),
    fetchPuntosTorneosActivos(supabase).catch(() => new Map<string, PuntosJornada[]>()),
  ]);
  const d = visibles.data as { filtrar?: boolean; torneos?: string[]; ids?: string[] } | null;
  // Si falla (o aún no está la migración), se enseñan todos: mejor eso que una lista vacía.
  if (visibles.error || !d) return { filtrar: false, torneos: [], ids: new Set(), puntosActivos };
  return {
    filtrar: !!d.filtrar,
    torneos: d.torneos ?? [],
    ids: new Set(d.ids ?? []),
    puntosActivos,
  };
}
