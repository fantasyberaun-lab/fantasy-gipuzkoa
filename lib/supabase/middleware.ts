import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rutas que requieren sesión iniciada. Todo lo que no esté aquí (login,
// registro, y cualquier página pública futura) queda accesible sin login.
const RUTAS_PROTEGIDAS = [
  "/plantilla",
  "/mercado",
  "/match",
  "/reyes",
  "/jugadores",
  "/clasificacion",
  "/torneos",
  "/notificaciones",
  "/chat",
  "/managers",
  "/minijuegos",
  "/liga",
];
const RUTAS_SOLO_SIN_SESION = ["/login", "/registro", "/recuperar"];
const RUTAS_SOLO_ROOT = ["/admin"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANTE: no quitar esta llamada. Es la que de verdad refresca el
  // token de sesión si está a punto de caducar; sin ella la gente se
  // quedaría deslogueada sin avisar en mitad del uso de la app.
  // getClaims comprueba la firma del token aquí mismo con la clave pública del
  // proyecto (firma asimétrica ECC), sin preguntar a Supabase Auth en cada
  // petición como hacía getUser. La clave pública se descarga y se guarda unos
  // minutos.
  const { data } = await supabase.auth.getClaims();
  const userId = (data?.claims?.sub as string | undefined) ?? null;
  const user = userId ? { id: userId } : null;

  const { pathname } = request.nextUrl;
  const esRutaProtegida = RUTAS_PROTEGIDAS.some((r) => pathname.startsWith(r));
  const esRutaSoloSinSesion = RUTAS_SOLO_SIN_SESION.some((r) =>
    pathname.startsWith(r)
  );
  const esRutaSoloRoot = RUTAS_SOLO_ROOT.some((r) => pathname.startsWith(r));

  if (!user && (esRutaProtegida || esRutaSoloRoot)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // La portada pública ("/") es para visitantes y buscadores; quien ya tiene
  // sesión va directo a su plantilla.
  if (user && (esRutaSoloSinSesion || pathname === "/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/plantilla";
    return NextResponse.redirect(url);
  }

  if (user && esRutaSoloRoot) {
    const { data: perfil } = await supabase
      .from("profiles")
      .select("rol")
      .eq("id", user.id)
      .maybeSingle();

    if (perfil?.rol !== "root") {
      const url = request.nextUrl.clone();
      url.pathname = "/plantilla";
      return NextResponse.redirect(url);
    }
  }

  return response;
}
