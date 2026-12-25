// Lector de la Liga Gipuzkoana por equipos en kirolak.gipuzkoa.eus (Diputación).
//
// Este lector solo recoge datos de EQUIPO: qué equipo juega contra cuál cada jornada y el
// marcador del encuentro (puntos de tablero, p. ej. 3-1). Las alineaciones (que se publican
// el día de la ronda) y el orden de fuerza se leen o cargan en pasos aparte.
//
// Se lee una competición (ref + cat) entera: la página de competición da los grupos y la
// del calendario de cada grupo trae todas las jornadas con su resultado.
// Solo se ejecuta en el servidor, a petición del admin (como el resto del importador).

import * as cheerio from "cheerio";
import { ErrorImportador, sinTildes } from "./texto";

export interface EquipoKirolak {
  // Id del equipo en Kirolak (parámetro eq=), estable dentro de la competición.
  kirolakId: number;
  nombre: string;
}

export interface EncuentroKirolak {
  jornada: number;
  fecha: string | null; // YYYY-MM-DD
  local: EquipoKirolak;
  visitante: EquipoKirolak;
  // Puntos de tablero de cada equipo; null mientras no haya resultado.
  puntosLocal: number | null;
  puntosVisitante: number | null;
}

export interface GrupoKirolak {
  grupo: number;
  nombre: string; // "L.G. PRIMERA GRUPO A"
  equipos: EquipoKirolak[];
  encuentros: EncuentroKirolak[];
}

export interface CompeticionKirolak {
  url: string;
  ref: number;
  cat: number;
  grupos: GrupoKirolak[];
  avisos: string[];
}

const ORIGEN = "https://kirolak.gipuzkoa.eus";
const HOST_KIROLAK = /^kirolak\.gipuzkoa\.eus$/i;
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 3_000_000;
const MAX_GRUPOS = 8;
const USER_AGENT = "FantasyGipuzkoa/1.0 (importacion manual desde el panel de administracion)";

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

const limpiar = (t: string) => t.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

// "sábado, 16 de enero de 2027" -> "2027-01-16"
export function fechaKirolak(texto: string): string | null {
  const m = sinTildes(limpiar(texto)).toLowerCase().match(/(\d{1,2}) de ([a-z]+) de (\d{4})/);
  if (!m) return null;
  const mes = MESES[m[2]];
  if (!mes) return null;
  return `${m[3]}-${String(mes).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

// "3" -> 3 · "2½" / "2,5" -> 2.5 · "-" o vacío -> null (sin resultado)
export function puntosKirolak(texto: string): number | null {
  const t = limpiar(texto).replace(",", ".");
  if (!/\d|½/.test(t)) return null;
  const medio = t.includes("½");
  const num = parseFloat(t.replace("½", ""));
  if (Number.isNaN(num)) return medio ? 0.5 : null;
  return num + (medio ? 0.5 : 0);
}

function equipoDeEnlace(a: { text(): string; attr(nombre: string): string | undefined }): EquipoKirolak | null {
  const nombre = limpiar(a.text());
  const eq = a.attr("href")?.match(/[?&]eq=(\d+)/);
  if (!nombre || !eq) return null;
  return { kirolakId: Number(eq[1]), nombre };
}

// Interpreta la página de calendario de UN grupo (todas las jornadas).
export function parsearCalendarioKirolak(html: string, grupo: number): GrupoKirolak {
  const $ = cheerio.load(html);
  const nombre = limpiar($("h2.sec2").first().text());
  const equipos = new Map<number, EquipoKirolak>();
  const encuentros: EncuentroKirolak[] = [];

  $("div.jornada").each((_, bloque) => {
    const cab = $(bloque).find(".n-liga h3").first().text();
    const jornada = Number(limpiar(cab).match(/(\d+)/)?.[1]);
    if (!jornada) return;
    const fecha = fechaKirolak($(bloque).find(".calendario-completo").first().text());

    // La tabla de la jornada es hermana del bloque de cabecera, no hija.
    const tabla = $(bloque).find("table").first().length
      ? $(bloque).find("table").first()
      : $(bloque).nextAll("table").first();

    tabla.find("tr").each((_, tr) => {
      const enlaces = $(tr).find("a");
      if (enlaces.length < 2) return;
      const local = equipoDeEnlace(enlaces.first());
      const visitante = equipoDeEnlace(enlaces.last());
      if (!local || !visitante) return;
      const marcador = $(tr)
        .find(".resultado")
        .map((_, s) => puntosKirolak($(s).text()))
        .get() as (number | null)[];
      const hayResultado = marcador.length >= 2 && marcador[0] !== null && marcador[1] !== null;
      equipos.set(local.kirolakId, local);
      equipos.set(visitante.kirolakId, visitante);
      encuentros.push({
        jornada,
        fecha,
        local,
        visitante,
        puntosLocal: hayResultado ? marcador[0] : null,
        puntosVisitante: hayResultado ? marcador[1] : null,
      });
    });
  });

  return { grupo, nombre, equipos: [...equipos.values()], encuentros };
}

// Números de grupo que aparecen en la página de competición (gr=1, gr=2...).
export function gruposDePagina(html: string): number[] {
  const grupos = new Set<number>();
  for (const m of html.matchAll(/competiciones-calendario\.asp\?[^"']*?[?&;]gr=(\d+)/g)) {
    grupos.add(Number(m[1]));
  }
  return [...grupos].sort((a, b) => a - b);
}

// ---------- Descarga ----------

export function idsCompeticionKirolak(texto: string): { ref: number; cat: number } {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    throw new ErrorImportador("Eso no parece un enlace. Pega la URL de la competición en kirolak.gipuzkoa.eus.");
  }
  if (!HOST_KIROLAK.test(url.hostname)) {
    throw new ErrorImportador("El enlace tiene que ser de kirolak.gipuzkoa.eus.");
  }
  const p = url.searchParams;
  const ref = Number(p.get("qref") ?? p.get("ref"));
  const cat = Number(p.get("qcat") ?? p.get("cat"));
  if (!Number.isInteger(ref) || ref <= 0 || !Number.isInteger(cat) || cat <= 0) {
    throw new ErrorImportador("Falta la competición en el enlace (qref y qcat).");
  }
  return { ref, cat };
}

async function descargar(ruta: string): Promise<string> {
  const url = new URL(ruta, ORIGEN);
  if (!HOST_KIROLAK.test(url.hostname)) throw new ErrorImportador("Dirección no permitida.");
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "error",
      cache: "no-store",
      signal: control.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "text/html", "Accept-Language": "es,en;q=0.8" },
    });
    if (!res.ok) throw new ErrorImportador(`Kirolak ha respondido con el error ${res.status}.`);
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > MAX_BYTES) throw new ErrorImportador("La página es demasiado grande.");
    // La web sirve ISO-8859-1/Windows-1252, no UTF-8 (tildes y eñes).
    return new TextDecoder("windows-1252").decode(bytes);
  } catch (e) {
    if (e instanceof ErrorImportador) throw e;
    if ((e as { name?: string })?.name === "AbortError") {
      throw new ErrorImportador("Kirolak ha tardado demasiado en responder.");
    }
    throw new ErrorImportador("No he podido conectar con Kirolak.");
  } finally {
    clearTimeout(temporizador);
  }
}

const QUERY = "deporte=todos&deportetmp=ajedrez";

export async function leerCompeticionKirolak(enlace: string): Promise<CompeticionKirolak> {
  const { ref, cat } = idsCompeticionKirolak(enlace);
  const avisos: string[] = [];

  const portada = await descargar(`/es/competiciones.asp?${QUERY}&qref=${ref}&qcat=${cat}`);
  const numeros = gruposDePagina(portada).slice(0, MAX_GRUPOS);
  if (numeros.length === 0) {
    throw new ErrorImportador("No he encontrado grupos en esa competición. ¿Es el enlace correcto?");
  }

  // Una petición detrás de otra, solo las necesarias.
  const grupos: GrupoKirolak[] = [];
  for (const gr of numeros) {
    const html = await descargar(
      `/es/competiciones-calendario.asp?${QUERY}&ref=${ref}&cat=${cat}&gr=${gr}&clas=0`
    );
    const grupo = parsearCalendarioKirolak(html, gr);
    if (grupo.encuentros.length === 0) avisos.push(`El grupo ${gr} no tiene encuentros publicados.`);
    grupos.push(grupo);
  }

  return {
    url: `${ORIGEN}/es/competiciones.asp?${QUERY}&qref=${ref}&qcat=${cat}`,
    ref,
    cat,
    grupos,
    avisos,
  };
}
