import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Consulta la ficha pública de un jugador en la FIDE (ratings.fide.com/profile/<id>) y devuelve su
// sexo, año de nacimiento y título. Lo usa Admin > Reyes al cargar participantes, para darlos de alta en
// `players` con el precio inicial del juego (que depende de la edad). Acción explícita del
// administrador: solo root. El middleware no protege /api, así que se comprueba aquí.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Un lote de FIDE IDs por petición: con el límite de tiempo de la función no caben muchos más.
export const maxDuration = 30;

const error = (mensaje: string, status: number) =>
  NextResponse.json({ ok: false, mensaje }, { status });

const TITULOS: Record<string, string> = {
  grandmaster: "GM",
  "international master": "IM",
  "fide master": "FM",
  "candidate master": "CM",
  "woman grandmaster": "WGM",
  "woman international master": "WIM",
  "woman fide master": "WFM",
  "woman candidate master": "WCM",
};

const RE_ANIO = /profile-info-byear[^>]*>\s*(\d{4})/;
const RE_SEXO = /profile-info-sex[^>]*>\s*(Male|Female)/i;
// Título: <div class="profile-info-title"><p>Grandmaster</p>. "None" = sin título.
const RE_TITULO = /profile-info-title[^>]*>\s*<p>\s*([^<]+?)\s*<\/p>/i;
// Tope de lectura: los datos están al principio de la ficha (que pesa unos 700 KB); basta leer hasta
// tenerlos, y por si la FIDE cambia el HTML no se pasa de aquí.
const MAX_BYTES = 200_000;

// Lee la ficha en streaming y corta en cuanto están el año, el sexo y el título (o se llega al tope):
// así no se descargan los ~700 KB de cada ficha.
async function leerCabecera(respuesta: Response): Promise<string> {
  const lector = respuesta.body?.getReader();
  if (!lector) return respuesta.text();
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      bytes += value.length;
      html += decoder.decode(value, { stream: true });
      if ((RE_ANIO.test(html) && RE_SEXO.test(html) && RE_TITULO.test(html)) || bytes >= MAX_BYTES) break;
    }
  } finally {
    lector.cancel().catch(() => {});
  }
  return html;
}

interface FichaFide {
  ok: true;
  fideId: string;
  sexo: "M" | "F" | null;
  anio: number | null;
  titulo: string | null;
}

async function fichaFide(id: string): Promise<FichaFide | null> {
  try {
    const respuesta = await fetch(`https://ratings.fide.com/profile/${id}`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; FantasyBeraun/1.0)", Accept: "text/html" },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!respuesta.ok) return null;
    const html = await leerCabecera(respuesta);
    const anioTexto = html.match(RE_ANIO)?.[1];
    const sexoTexto = html.match(RE_SEXO)?.[1]?.toLowerCase();
    const anio = anioTexto ? Number(anioTexto) : null;
    const tituloTexto = html.match(RE_TITULO)?.[1]?.toLowerCase() ?? "";
    return {
      ok: true,
      fideId: id,
      sexo: sexoTexto === "female" ? "F" : sexoTexto === "male" ? "M" : null,
      anio: anio && anio >= 1900 && anio <= 2100 ? anio : null,
      titulo: TITULOS[tituloTexto] ?? null,
    };
  } catch {
    return null;
  }
}

// Petición: {fideId} (una ficha) o {fideIds: [...]} (un lote, máx. 20, con 6 consultas a la vez).
// Respuesta de un lote: {ok, fichas: {<id>: {sexo, anio, titulo}}, fallidos: [ids]}.
export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return error("Tienes que iniciar sesión.", 401);
  const { data: esRoot } = await supabase.rpc("es_root");
  if (esRoot !== true) return error("Solo el administrador.", 403);

  let cuerpo: { fideId?: unknown; fideIds?: unknown };
  try {
    cuerpo = (await request.json()) as { fideId?: unknown; fideIds?: unknown };
  } catch {
    return error("Petición no válida.", 400);
  }

  if (Array.isArray(cuerpo.fideIds)) {
    const ids = Array.from(new Set(cuerpo.fideIds.map(String))).filter((x) => /^[0-9]{3,10}$/.test(x)).slice(0, 20);
    const fichas: Record<string, { sexo: "M" | "F" | null; anio: number | null; titulo: string | null }> = {};
    const fallidos: string[] = [];
    const cola = [...ids];
    const trabajador = async () => {
      for (let id = cola.shift(); id; id = cola.shift()) {
        const f = await fichaFide(id);
        if (f) fichas[id] = { sexo: f.sexo, anio: f.anio, titulo: f.titulo };
        else fallidos.push(id);
      }
    };
    await Promise.all(Array.from({ length: 6 }, trabajador));
    return NextResponse.json({ ok: true, fichas, fallidos });
  }

  const id = String(cuerpo.fideId ?? "");
  if (!/^[0-9]{3,10}$/.test(id)) return error("FIDE ID no válido.", 400);
  const ficha = await fichaFide(id);
  return ficha ? NextResponse.json(ficha) : error("No se pudo consultar la FIDE.", 502);
}
