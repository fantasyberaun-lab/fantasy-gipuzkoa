// Interpretación de los textos de resultado de Chess-Results e Info64.

import type { ResultadoOrigen, TipoSinRival } from "./tipos";

function compactar(texto: string): string {
  return texto
    .replace(/\u00bd/g, "0.5")
    .replace(/1\/2/g, "0.5")
    .replace(/,/g, ".")
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\s+/g, "")
    .toLowerCase();
}

// Marcas de "sin jugar" pegadas a un marcador: 1-0f, 1F-0F, 1-0 ff, 1-0 (f), 1-0 w.o.
const RE_MARCA_SIN_JUGAR = /\(?(?:ff|f|w\.?o\.?)\)?/g;

// ¿El texto es de una partida decidida por no presentación?
//   +--, --+, +-, -+, +:-, -:+, -:-, ---, 1-0f, 0F-1F ...
export function esIncomparecencia(texto: string): boolean {
  const t = compactar(texto);
  if (t === "" || t === "-") return false;
  return /[+:]/.test(t) || /^-+$/.test(t) || t.replace(RE_MARCA_SIN_JUGAR, "") !== t;
}

// Quién se lleva el punto en una incomparecencia, o null si no se puede saber
// (no se presenta ninguno, o el texto no lo deja claro).
function ganadorIncomparecencia(t: string): "blancas" | "negras" | null {
  if (t.includes("+")) {
    const empieza = t.startsWith("+");
    const acaba = t.endsWith("+");
    if (empieza === acaba) return null;
    return empieza ? "blancas" : "negras";
  }
  const marcador = t.replace(RE_MARCA_SIN_JUGAR, "");
  if (marcador === "1-0") return "blancas";
  if (marcador === "0-1") return "negras";
  return null;
}

// Resultado de una partida con los dos rivales presentes, visto desde blancas.
// Una incomparecencia con ganador claro cuenta como victoria y derrota normales
// (esIncomparecencia() dice si lo fue); solo queda como "incomparecencia" la que
// no tiene ganador.
export function interpretarResultadoPartida(texto: string): ResultadoOrigen {
  const t = compactar(texto);
  if (t === "" || t === "*" || t === "-" || t === "?") return "pendiente";
  if (t === "1-0") return "blancas";
  if (t === "0-1") return "negras";
  if (t === "0.5-0.5") return "tablas";
  if (esIncomparecencia(texto)) return ganadorIncomparecencia(t) ?? "incomparecencia";
  return "desconocido";
}

// Jugador que aparece sin rival. Bye de punto completo ("+", "1", "bye") y bye
// pedido por el jugador (medio punto, "0.5" / "½") puntúan igual: descanso.
export function interpretarSinRival(texto: string): TipoSinRival | "pendiente" {
  const t = compactar(texto);
  if (t === "*" || t === "?") return "pendiente";
  if (t === "+" || t === "1" || t === "1.0" || t.includes("bye")) return "descanso";
  if (t === "0.5") return "descanso";
  if (t === "0" || t === "0.0" || t === "-") return "ausente";
  return "otro";
}