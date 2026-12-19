// Ayudas del evento "Torneo de Reyes" (0148): formato de precios y puntos, y paso de lo que lee el
// importador de Chess-Results a resultados por jugador. Sin dependencias del navegador.
import type { JugadorOrigen, RondaOrigen } from "@/lib/importador/tipos";

export const URL_CHESS_RESULTS_REYES = "https://s3.chess-results.com/tnr1497846.aspx?lan=2&SNode=S0";

// Título FIDE para mostrar: en castellano y euskera como en España (MI, MF, GMF...); en inglés, el código FIDE.
const TITULO_ES: Record<string, string> = { GM: "GM", IM: "MI", FM: "MF", CM: "CM", WGM: "GMF", WIM: "MIF", WFM: "MFF", WCM: "CMF" };
export function tituloVisible(titulo: string | null | undefined, locale: string): string | null {
  if (!titulo) return null;
  return locale.toLowerCase().startsWith("en") ? titulo : (TITULO_ES[titulo] ?? titulo);
}

// "12" / "12,5" (millones).
export function precioTexto(n: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(n);
}

// "3" / "3½" / "½" (puntos de ajedrez).
export function puntosAjedrez(n: number): string {
  const entero = Math.floor(n + 1e-9);
  const medio = n - entero >= 0.5 - 1e-9;
  if (!medio) return String(entero);
  return entero === 0 ? "½" : `${entero}½`;
}

export function claveNombre(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z\s]/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" "); // "Apellido, Nombre" y "Nombre Apellido" dan la misma clave
}

export interface JugadorLocal {
  id: string;
  nombre: string;
  fideId: string | null;
  externo?: boolean; // menor anónimo: se empareja SOLO por el nº del ranking inicial
  rank?: number | null;
}

export interface ResultadoRondaJugador {
  jugadorId: string;
  nombre: string;
  resultado: number;
}

// Resultado de cada jugador en una ronda a partir de lo que lee el importador.
// Descanso: no se puede distinguir bye de punto de bye de medio punto con el texto normalizado,
// así que se usa el texto del resultado ("1", "+", "bye" = 1; "0.5" / "½" = 0,5).
export function resultadosDeRonda(
  ronda: RondaOrigen,
  locales: JugadorLocal[]
): { resultados: ResultadoRondaJugador[]; sinEmparejar: string[]; pendientes: number } {
  const porFide = new Map<string, JugadorLocal>();
  const porNombre = new Map<string, JugadorLocal>();
  const porRank = new Map<number, JugadorLocal>();
  for (const j of locales) {
    if (j.externo) {
      if (j.rank != null) porRank.set(j.rank, j);
      continue; // su nombre no es real: nunca se empareja por nombre
    }
    if (j.fideId) porFide.set(j.fideId, j);
    porNombre.set(claveNombre(j.nombre), j);
  }
  const buscar = (o: JugadorOrigen) =>
    (o.fideId ? porFide.get(o.fideId) : undefined) ??
    porNombre.get(claveNombre(o.nombre)) ??
    (o.rank != null ? porRank.get(o.rank) : undefined);

  const resultados: ResultadoRondaJugador[] = [];
  const sinEmparejar: string[] = [];
  let pendientes = 0;
  const poner = (o: JugadorOrigen, r: number) => {
    const l = buscar(o);
    if (!l) {
      sinEmparejar.push(o.nombre);
      return;
    }
    resultados.push({ jugadorId: l.id, nombre: l.nombre, resultado: r });
  };

  for (const p of ronda.partidas) {
    if (p.resultado === "blancas") {
      poner(p.blancas, 1);
      poner(p.negras, 0);
    } else if (p.resultado === "negras") {
      poner(p.blancas, 0);
      poner(p.negras, 1);
    } else if (p.resultado === "tablas") {
      poner(p.blancas, 0.5);
      poner(p.negras, 0.5);
    } else if (p.resultado === "incomparecencia") {
      // "1-0f" / "0-1f" / "+:-": el texto dice quién ganó; si no, se deja para revisar a mano.
      const t = p.textoResultado.replace(/\s+/g, "").toLowerCase();
      if (/^(1-0|\+:?-?)/.test(t)) {
        poner(p.blancas, 1);
        poner(p.negras, 0);
      } else if (/^(0-1|-:?\+)/.test(t)) {
        poner(p.blancas, 0);
        poner(p.negras, 1);
      } else {
        pendientes += 1;
      }
    } else {
      pendientes += 1; // pendiente o desconocido
    }
  }
  for (const s of ronda.sinRival) {
    const t = s.textoResultado.replace(/\s+/g, "").replace("½", "0.5").replace(",", ".").toLowerCase();
    if (s.tipo === "ausente") poner(s.jugador, 0);
    else if (t === "0.5") poner(s.jugador, 0.5);
    else if (s.tipo === "descanso") poner(s.jugador, 1);
    else pendientes += 1;
  }
  return { resultados, sinEmparejar, pendientes };
}
