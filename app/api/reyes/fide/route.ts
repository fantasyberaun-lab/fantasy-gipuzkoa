import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Consulta la ficha pública de un jugador en la FIDE (ratings.fide.com/profile/<id>) y devuelve su
// sexo, año de nacimiento y título. Lo usa Admin > Reyes al cargar participantes, para darlos de alta en
// `players` con el precio inicial del juego (que depende de la edad). Acción explícita del
// administrador: solo root. El middleware no protege /api, así que se comprueba aquí.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const error = (mensaje: string, status: number) =>
  NextResponse.json({ ok: false, mensaje }, { status });

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return error("Tienes que iniciar sesión.", 401);
  const { data: esRoot } = await supabase.rpc("es_root");
  if (esRoot !== true) return error("Solo el administrador.", 403);

  let id: string;
  try {
    const cuerpo = (await request.json()) as { fideId?: unknown };
    id = String(cuerpo.fideId ?? "");
  } catch {
    return error("Petición no válida.", 400);
  }
  if (!/^[0-9]{3,10}$/.test(id)) return error("FIDE ID no válido.", 400);

  try {
    const respuesta = await fetch(`https://ratings.fide.com/profile/${id}`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; FantasyBeraun/1.0)", Accept: "text/html" },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!respuesta.ok) return error(`La FIDE respondió ${respuesta.status}.`, 502);
    const html = await respuesta.text();

    const anioTexto = html.match(/profile-info-byear[^>]*>\s*(\d{4})/)?.[1];
    const sexoTexto = html.match(/profile-info-sex[^>]*>\s*(Male|Female)/i)?.[1]?.toLowerCase();
    const anio = anioTexto ? Number(anioTexto) : null;
    // Título: <div class="profile-info-title"><p>Grandmaster</p>. "None" = sin título.
    const tituloTexto = html.match(/profile-info-title[^>]*>\s*<p>\s*([^<]+?)\s*<\/p>/i)?.[1]?.toLowerCase() ?? "";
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
    return NextResponse.json({
      ok: true,
      fideId: id,
      sexo: sexoTexto === "female" ? "F" : sexoTexto === "male" ? "M" : null,
      anio: anio && anio >= 1900 && anio <= 2100 ? anio : null,
      titulo: TITULOS[tituloTexto] ?? null,
    });
  } catch {
    return error("No se pudo consultar la FIDE.", 502);
  }
}
