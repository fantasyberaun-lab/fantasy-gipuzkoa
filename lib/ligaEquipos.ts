// Liga Gipuzkoana por equipos (0160): tipos y utilidades de lectura. Los datos vienen de Kirolak.

export interface EquipoLiga {
  id: string;
  nombre: string;
}

export interface EncuentroLiga {
  id: string;
  jornada: number;
  fecha: string | null; // YYYY-MM-DD
  local: EquipoLiga;
  visitante: EquipoLiga;
  puntosLocal: number | null;
  puntosVisitante: number | null;
}

export interface GrupoLiga {
  grupo: number;
  nombre: string; // "L.G. PRIMERA GRUPO A"
  equipos: EquipoLiga[];
  encuentros: EncuentroLiga[];
}

export interface DivisionLiga {
  cat: number; // qcat de Kirolak
  grupos: GrupoLiga[];
}

// Orden y clave de texto de las divisiones, por código de Kirolak (qcat).
export const DIVISIONES_LIGA: { cat: number; clave: "preferente" | "primera" | "segunda" | "tercera" }[] = [
  { cat: 182, clave: "preferente" },
  { cat: 155, clave: "primera" },
  { cat: 157, clave: "segunda" },
  { cat: 158, clave: "tercera" },
];

// Los equipos del club (Beraun Bera A, B, C...) se resaltan.
export const esEquipoDelClub = (nombre: string) => /beraun/i.test(nombre);

export function jornadasDe(grupo: GrupoLiga): number[] {
  return [...new Set(grupo.encuentros.map((e) => e.jornada))].sort((a, b) => a - b);
}

// Jornada que se enseña al abrir: la primera que aún no ha terminado (fecha de hoy o posterior);
// si todas han pasado, la última. `hoy` en YYYY-MM-DD.
export function jornadaInicial(grupo: GrupoLiga, hoy: string): number {
  const jornadas = jornadasDe(grupo);
  for (const j of jornadas) {
    const fecha = grupo.encuentros.find((e) => e.jornada === j)?.fecha;
    if (!fecha || fecha >= hoy) return j;
  }
  return jornadas[jornadas.length - 1] ?? 1;
}

// Datos generales de la Liga Gipuzkoana 2027 (no los publica Kirolak en el calendario).
export const FECHA_INICIO_LIGA = "2027-01-16";
export const FECHA_FIN_LIGA = "2027-04-24";
